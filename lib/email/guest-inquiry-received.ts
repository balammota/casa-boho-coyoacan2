import { format, parseISO } from "date-fns";
import { enUS, es as esLocale } from "date-fns/locale";
import { Resend } from "resend";
import { hostInboxEmail } from "@/lib/email/host-inbox";
import {
  escapeHtml,
  guestWhatsAppCta,
  renderGuestEmailHtml,
  resolveGuestEmailLang,
  type GuestEmailLang,
} from "@/lib/email/guest-email-layout";
import { isAllowedExternalDocUrl } from "@/lib/lease-template-urls";

function formatMoney(amount: number, currency: "MXN" | "USD", lang: GuestEmailLang): string {
  return new Intl.NumberFormat(lang === "es" ? "es-MX" : "en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatStayDate(ymd: string, lang: GuestEmailLang): string {
  try {
    return format(parseISO(ymd), lang === "es" ? "EEEE d 'de' MMMM 'de' yyyy" : "EEEE, MMMM d, yyyy", {
      locale: lang === "es" ? esLocale : enUS,
    });
  } catch {
    return ymd;
  }
}

function leaseTemplateUrl(stayType: "short_stay" | "long_stay", lang: GuestEmailLang): string {
  const preferred = (
    stayType === "long_stay"
      ? lang === "es"
        ? process.env.NEXT_PUBLIC_LONG_STAY_LEASE_TEMPLATE_ES_URL
        : process.env.NEXT_PUBLIC_LONG_STAY_LEASE_TEMPLATE_EN_URL
      : lang === "es"
        ? process.env.NEXT_PUBLIC_SHORT_STAY_LEASE_TEMPLATE_ES_URL
        : process.env.NEXT_PUBLIC_SHORT_STAY_LEASE_TEMPLATE_EN_URL
  )?.trim() ?? "";
  if (isAllowedExternalDocUrl(preferred)) return preferred;
  const fallback = (
    stayType === "long_stay"
      ? lang === "es"
        ? process.env.NEXT_PUBLIC_LONG_STAY_LEASE_TEMPLATE_EN_URL
        : process.env.NEXT_PUBLIC_LONG_STAY_LEASE_TEMPLATE_ES_URL
      : lang === "es"
        ? process.env.NEXT_PUBLIC_SHORT_STAY_LEASE_TEMPLATE_EN_URL
        : process.env.NEXT_PUBLIC_SHORT_STAY_LEASE_TEMPLATE_ES_URL
  )?.trim() ?? "";
  return isAllowedExternalDocUrl(fallback) ? fallback : "";
}

export type GuestInquiryReceivedArgs = {
  guestName: string;
  guestEmail: string;
  publicId: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  guests: number;
  currency: "MXN" | "USD";
  totalAmount: number;
  depositAmount: number;
  stayType: "short_stay" | "long_stay";
  locale?: GuestEmailLang;
};

function paymentCopy(args: GuestInquiryReceivedArgs, lang: GuestEmailLang): string {
  const total = formatMoney(args.totalAmount, args.currency, lang);
  if (args.stayType === "long_stay") {
    const month = formatMoney(args.depositAmount, args.currency, lang);
    const due = formatMoney(args.depositAmount * 2, args.currency, lang);
    if (lang === "es") {
      return `Estancia larga: el día de la firma y llegada se cubre el primer mes de renta por adelantado (${month}) y un depósito de garantía equivalente a un mes (${month}). Total de ese día: ${due}. El pago se coordina con el anfitrión por transferencia bancaria o en efectivo. El depósito se reembolsa al terminar la estancia, si el departamento se entrega en buen estado.`;
    }
    return `Long stay: on signing and move-in day, the first month of rent is paid in advance (${month}) plus a security deposit equal to one month (${month}). Total due that day: ${due}. Payment is coordinated with the host by bank transfer or cash. The deposit is refunded at the end of the stay if the apartment is returned in good condition.`;
  }
  if (lang === "es") {
    return `Estancia corta: el pago corresponde al total cotizado de las fechas seleccionadas (${total}). Se coordina con el anfitrión y puede hacerse por transferencia bancaria o en efectivo, según se acuerde. No hay depósito de garantía en estancias cortas.`;
  }
  return `Short stay: payment is the quoted total for the selected dates (${total}). It is coordinated with the host and may be made by bank transfer or cash, as agreed. Short stays do not require a security deposit.`;
}

export function buildGuestInquiryReceivedEmail(args: GuestInquiryReceivedArgs): {
  subject: string;
  text: string;
  html: string;
} {
  const lang = resolveGuestEmailLang(args.locale);
  const name = args.guestName.trim() || (lang === "es" ? "huésped" : "guest");
  const stay = args.stayType === "long_stay"
    ? lang === "es" ? "Estancia larga" : "Long stay"
    : lang === "es" ? "Estancia corta" : "Short stay";
  const checkIn = formatStayDate(args.checkIn, lang);
  const checkOut = formatStayDate(args.checkOut, lang);
  const total = formatMoney(args.totalAmount, args.currency, lang);
  const templateUrl = leaseTemplateUrl(args.stayType, lang);
  const whatsapp = guestWhatsAppCta(lang, args.publicId);

  const copy = lang === "es"
    ? {
        subject: `Solicitud recibida · ${args.publicId} · Casa Boho Coyoacán`,
        eyebrow: "Solicitud recibida",
        title: "Ya tenemos tu solicitud",
        greeting: `Hola ${name},`,
        intro:
          "Recibimos tu solicitud de reserva. El anfitrión se pondrá en contacto contigo para confirmar disponibilidad y los siguientes pasos.",
        details: [
          { label: "Código", value: args.publicId },
          { label: "Tipo", value: stay },
          { label: "Entrada", value: checkIn },
          { label: "Salida", value: checkOut },
          { label: "Noches", value: String(args.nights) },
          { label: "Huéspedes", value: String(args.guests) },
          { label: "Total estimado", value: `${total} ${args.currency}` },
        ],
        scheduleTitle: "Horario",
        schedule: "Entrada a partir de las 15:00. Salida antes de las 11:00.",
        paymentTitle: "Pago",
        contractTitle: "Contrato",
        contract:
          "El contrato se firma en persona con el anfitrión, normalmente el día de tu llegada, salvo que se acuerde otro procedimiento.",
        templateLabel: "Ver plantilla del contrato",
        note: "Esta cotización es orientativa hasta que el anfitrión confirme la estancia.",
      }
    : {
        subject: `Request received · ${args.publicId} · Casa Boho Coyoacán`,
        eyebrow: "Request received",
        title: "We have your request",
        greeting: `Hi ${name},`,
        intro:
          "We received your booking request. The host will get in touch with you to confirm availability and next steps.",
        details: [
          { label: "Code", value: args.publicId },
          { label: "Stay type", value: stay },
          { label: "Check-in", value: checkIn },
          { label: "Check-out", value: checkOut },
          { label: "Nights", value: String(args.nights) },
          { label: "Guests", value: String(args.guests) },
          { label: "Estimated total", value: `${total} ${args.currency}` },
        ],
        scheduleTitle: "Schedule",
        schedule: "Check-in after 3:00 pm. Check-out before 11:00 am.",
        paymentTitle: "Payment",
        contractTitle: "Contract",
        contract:
          "The contract is signed in person with the host, usually on arrival day, unless another process is agreed.",
        templateLabel: "View contract template",
        note: "This quote is an estimate until the host confirms the stay.",
      };

  const text = [
    copy.greeting,
    "",
    copy.intro,
    "",
    ...copy.details.map((row) => `${row.label}: ${row.value}`),
    "",
    copy.scheduleTitle,
    copy.schedule,
    "",
    copy.paymentTitle,
    paymentCopy(args, lang),
    "",
    copy.contractTitle,
    copy.contract,
    ...(templateUrl ? [templateUrl] : []),
    "",
    copy.note,
    "",
    whatsapp.textLine,
    "",
    "Casa Boho Coyoacán",
  ].join("\n");

  const html = renderGuestEmailHtml({
    lang,
    preheader: copy.intro,
    eyebrow: copy.eyebrow,
    title: copy.title,
    greeting: copy.greeting,
    intro: copy.intro,
    details: copy.details,
    sections: [
      { title: copy.scheduleTitle, body: escapeHtml(copy.schedule) },
      { title: copy.paymentTitle, body: escapeHtml(paymentCopy(args, lang)) },
      {
        title: copy.contractTitle,
        body: escapeHtml(copy.contract),
        extraHtml: templateUrl
          ? `<p style="margin:14px 0 0;"><a href="${escapeHtml(templateUrl)}" style="color:#daa520;font-weight:700;text-decoration:none;">${escapeHtml(copy.templateLabel)}</a></p>`
          : "",
      },
    ],
    note: `${copy.note} ${whatsapp.note}`,
    ctas: [{ href: whatsapp.href, label: whatsapp.label, tone: whatsapp.tone }],
  });

  return { subject: copy.subject, text, html };
}

/**
 * Correo automático al huésped cuando envía una solicitud.
 * El idioma sigue el del formulario. Best-effort: si falta Resend, no rompe la solicitud.
 */
export async function sendGuestInquiryReceivedEmail(
  args: GuestInquiryReceivedArgs
): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.RESEND_FROM_EMAIL?.trim();
  const replyTo = hostInboxEmail();
  if (!apiKey || !from) return;

  const { subject, text, html } = buildGuestInquiryReceivedEmail(args);

  try {
    const resend = new Resend(apiKey);
    await resend.emails.send({
      from,
      to: [args.guestEmail.trim()],
      ...(replyTo ? { replyTo } : {}),
      subject,
      text,
      html,
    });
  } catch (e) {
    console.error("[guest-inquiry-received] Resend:", e);
  }
}
