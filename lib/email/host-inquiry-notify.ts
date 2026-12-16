import { Resend } from "resend";
import { hostInboxEmail } from "@/lib/email/host-inbox";
import { guestWhatsAppHref, sendHostWhatsAppAlert } from "@/lib/notify/host-whatsapp";

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export type HostInquiryNotifyArgs = {
  requestUrl: string;
  reservationId: string;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  message: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  guests: number;
  currency: "MXN" | "USD";
  total: number;
  publicId: string;
  stayType: "short_stay" | "long_stay";
};

function formatMoney(amount: number, currency: "MXN" | "USD"): string {
  return new Intl.NumberFormat(currency === "USD" ? "en-US" : "es-MX", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

function adminLink(requestUrl: string, reservationId: string): string {
  try {
    return `${new URL(requestUrl).origin}/admin/reservations/${reservationId}`;
  } catch {
    const origin =
      process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ?? "http://localhost:3000";
    return `${origin}/admin/reservations/${reservationId}`;
  }
}

export function hostInquiryWhatsAppText(args: HostInquiryNotifyArgs): string {
  const stay = args.stayType === "long_stay" ? "Estancia larga" : "Estancia corta";
  const msg = args.message.trim();
  return [
    "Nueva solicitud — Casa Boho Coyoacán",
    `Código: ${args.publicId}`,
    `Nombre: ${args.guestName}`,
    `Email: ${args.guestEmail}`,
    `Teléfono: ${args.guestPhone}`,
    `Entrada: ${args.checkIn}`,
    `Salida: ${args.checkOut}`,
    `Noches: ${args.nights}`,
    `Huéspedes: ${args.guests}`,
    `Tipo: ${stay}`,
    `Total estimado: ${formatMoney(args.total, args.currency)} (${args.currency})`,
    ...(msg ? [`Mensaje: ${msg}`] : []),
    `Revisar en admin: ${adminLink(args.requestUrl, args.reservationId)}`,
  ].join("\n");
}

export async function sendHostInquiryEmail(args: HostInquiryNotifyArgs): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.RESEND_FROM_EMAIL?.trim();
  const to = hostInboxEmail();
  if (!apiKey || !from) {
    console.error("[host-inquiry-notify] Faltan RESEND_API_KEY o RESEND_FROM_EMAIL.");
    return;
  }

  const total = formatMoney(args.total, args.currency);
  const msg = args.message.trim();
  const link = adminLink(args.requestUrl, args.reservationId);
  const stay = args.stayType === "long_stay" ? "Estancia larga" : "Estancia corta";
  const guestWa = guestWhatsAppHref(args.guestPhone);
  const resend = new Resend(apiKey);

  const text = [
    "Nueva solicitud de reserva — Casa Boho Coyoacán",
    "",
    `Código: ${args.publicId}`,
    `Nombre: ${args.guestName}`,
    `Email: ${args.guestEmail}`,
    `Teléfono: ${args.guestPhone}`,
    ...(guestWa ? [`WhatsApp del huésped: ${guestWa}`] : []),
    ...(msg ? ["", "Mensaje:", msg] : []),
    "",
    "---",
    `Entrada: ${args.checkIn}`,
    `Salida: ${args.checkOut}`,
    `Noches: ${args.nights}`,
    `Huéspedes: ${args.guests}`,
    `Tipo: ${stay}`,
    `Total estimado: ${total} (${args.currency})`,
    "",
    `Revisar y aprobar en admin: ${link}`,
    "",
    `Responde a este correo para contactar a ${args.guestEmail}.`,
  ].join("\n");

  const html = `
    <h2>Casa Boho Coyoacán</h2>
    <p><strong>Nueva solicitud de reserva</strong></p>
    <p>
      <strong>Código:</strong> ${escapeHtml(args.publicId)}<br/>
      <strong>Nombre:</strong> ${escapeHtml(args.guestName)}<br/>
      <strong>Email:</strong> <a href="mailto:${escapeHtml(args.guestEmail)}">${escapeHtml(args.guestEmail)}</a><br/>
      <strong>Teléfono:</strong> ${escapeHtml(args.guestPhone)}
      ${
        guestWa
          ? `<br/><strong>WhatsApp del huésped:</strong> <a href="${escapeHtml(guestWa)}">${escapeHtml(guestWa)}</a>`
          : ""
      }
    </p>
    ${
      msg
        ? `<p><strong>Mensaje:</strong><br/>${escapeHtml(msg).replace(/\n/g, "<br/>")}</p>`
        : ""
    }
    <hr style="border:none;border-top:1px solid #eae0e0" />
    <p>
      <strong>Entrada:</strong> ${escapeHtml(args.checkIn)}<br/>
      <strong>Salida:</strong> ${escapeHtml(args.checkOut)}<br/>
      <strong>Noches:</strong> ${args.nights}<br/>
      <strong>Huéspedes:</strong> ${args.guests}<br/>
      <strong>Tipo:</strong> ${escapeHtml(stay)}<br/>
      <strong>Total estimado:</strong> ${escapeHtml(total)} (${args.currency})
    </p>
    <p style="margin-top: 18px;">
      <a href="${escapeHtml(link)}" style="display:inline-block;background:#363636;color:#ffffff;text-decoration:none;padding:10px 16px;border-radius:999px;font-weight:600;">
        Revisar y aprobar en Admin
      </a>
    </p>
  `.trim();

  await resend.emails.send({
    from,
    to: [to],
    replyTo: args.guestEmail,
    subject: `Nueva solicitud — ${args.guestName} — ${args.publicId}`,
    text,
    html,
  });
}

export async function notifyHostNewInquiry(args: HostInquiryNotifyArgs): Promise<void> {
  try {
    await sendHostInquiryEmail(args);
  } catch (emailErr) {
    console.error("[host-inquiry-notify] email error:", emailErr);
  }
  try {
    await sendHostWhatsAppAlert(hostInquiryWhatsAppText(args));
  } catch (waErr) {
    console.error("[host-inquiry-notify] whatsapp error:", waErr);
  }
}
