import { differenceInCalendarDays } from "date-fns";
import { NextResponse } from "next/server";
import { z } from "zod";
import { sendGuestInquiryReceivedEmail } from "@/lib/email/guest-inquiry-received";
import { notifyHostNewInquiry } from "@/lib/email/host-inquiry-notify";
import { calculateStayPrice, type StayRates } from "@/lib/pricing";
import { encodeGuestLocaleNotes } from "@/lib/reservations/guest-locale";
import { classifyStay } from "@/lib/reservations/types";
import { consumeRateLimit } from "@/lib/security/rate-limit";
import { assertSameOrigin, getClientIp } from "@/lib/security/request-guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PreRequestSchema = z.object({
  name: z.string().trim().min(2).max(200),
  email: z.string().trim().email().max(320),
  phone: z.string().trim().min(6).max(80),
  message: z.string().trim().max(5000).optional().default(""),
  guests: z.number().int().min(1).max(20),
  checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  locale: z.enum(["es", "en"]).optional(),
  currency: z.enum(["MXN", "USD"]),
  website: z.string().optional().default(""),
});

type PricingRow = {
  night_rate: number;
  week_rate: number;
  month_rate: number;
  night_rate_usd?: number | null;
  week_rate_usd?: number | null;
  month_rate_usd?: number | null;
  min_stay_nights?: number | null;
};

function ymdToLocalDate(ymd: string): Date {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function mkPublicId() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const rnd = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `RSV-${y}${m}-${rnd}`;
}

export async function POST(request: Request) {
  const originErr = assertSameOrigin(request);
  if (originErr) return originErr;

  const ip = getClientIp(request);
  const limit = consumeRateLimit(`reservation:pre:${ip}`, 30, 60_000);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many requests. Please wait and try again." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
    );
  }

  const raw = await request.json().catch(() => null);
  const parsed = PreRequestSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid payload.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }
  const body = parsed.data;
  if (body.website.trim().length > 0) return NextResponse.json({ ok: true });

  const checkInDate = ymdToLocalDate(body.checkIn);
  const checkOutDate = ymdToLocalDate(body.checkOut);
  const nights = differenceInCalendarDays(checkOutDate, checkInDate);
  if (nights <= 0 || nights > 365) {
    return NextResponse.json({ error: "Invalid stay range." }, { status: 400 });
  }

  const supabase = createAdminSupabaseClient();
  const { data: pricing, error: pricingError } = await supabase
    .from("pricing_settings")
    .select("*")
    .eq("id", 1)
    .maybeSingle();
  if (pricingError || !pricing) {
    return NextResponse.json({ error: "Pricing is not available." }, { status: 503 });
  }
  const row = pricing as PricingRow;
  const minStayNights =
    typeof row.min_stay_nights === "number" && row.min_stay_nights >= 1
      ? row.min_stay_nights
      : 2;
  if (nights < minStayNights) {
    return NextResponse.json(
      { error: `Minimum stay is ${minStayNights} nights.` },
      { status: 400 }
    );
  }
  const rates: StayRates =
    body.currency === "USD"
      ? {
          night: row.night_rate_usd ?? 55,
          week: row.week_rate_usd ?? 300,
          month: row.month_rate_usd ?? 1100,
        }
      : {
          night: row.night_rate,
          week: row.week_rate,
          month: row.month_rate,
        };
  const quote = calculateStayPrice(checkInDate, checkOutDate, rates);
  const { stayType, contractType } = classifyStay(quote.nights);
  const depositAmount = stayType === "long_stay" ? rates.month : 0;
  const guestLocale = body.locale === "en" ? "en" : "es";
  const reservationInsert = {
    public_id: mkPublicId(),
    guest_name: body.name,
    guest_email: body.email,
    guest_phone: body.phone,
    check_in: body.checkIn,
    check_out: body.checkOut,
    nights: quote.nights,
    guests: body.guests,
    currency: body.currency,
    total_amount: quote.total,
    cleaning_fee: 0,
    stay_type: stayType,
    contract_type: contractType,
    booking_status: "draft",
    payment_status: "draft",
    deposit_amount: depositAmount,
    notes: body.message || null,
    guest_locale: guestLocale,
  };
  const reservationSelect =
    "id, public_id, stay_type, contract_type, payment_status, deposit_amount, total_amount, currency, check_in, check_out, booking_status";

  let { data: reservation, error } = await supabase
    .from("reservations")
    .insert(reservationInsert)
    .select(reservationSelect)
    .single();
  if (error && /guest_locale/i.test(error.message)) {
    const legacyInsert = { ...reservationInsert };
    delete (legacyInsert as { guest_locale?: string }).guest_locale;
    const retry = await supabase
      .from("reservations")
      .insert({
        ...legacyInsert,
        notes: encodeGuestLocaleNotes(guestLocale, body.message || null),
      })
      .select(reservationSelect)
      .single();
    reservation = retry.data;
    error = retry.error;
  }
  if (error || !reservation) {
    return NextResponse.json({ error: "Could not create pre-request." }, { status: 502 });
  }

  try {
    await sendGuestInquiryReceivedEmail({
      guestName: body.name,
      guestEmail: body.email,
      publicId: reservation.public_id,
      checkIn: body.checkIn,
      checkOut: body.checkOut,
      nights: quote.nights,
      guests: body.guests,
      currency: body.currency,
      totalAmount: quote.total,
      depositAmount,
      stayType,
      locale: guestLocale,
    });
  } catch (emailErr) {
    console.error("[reservations/pre-request] guest email error:", emailErr);
  }

  await notifyHostNewInquiry({
    requestUrl: request.url,
    reservationId: reservation.id,
    guestName: body.name,
    guestEmail: body.email,
    guestPhone: body.phone,
    message: body.message,
    checkIn: body.checkIn,
    checkOut: body.checkOut,
    nights: quote.nights,
    guests: body.guests,
    currency: body.currency,
    total: quote.total,
    publicId: reservation.public_id,
    stayType,
  });

  return NextResponse.json({ ok: true, reservation });
}
