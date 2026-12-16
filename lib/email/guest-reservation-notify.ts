import { format, parseISO } from "date-fns";
import { enUS, es as esLocale } from "date-fns/locale";
import { Resend } from "resend";
import {
  escapeHtml,
  guestWhatsAppCta,
  renderGuestEmailHtml,
  resolveGuestEmailLang,
  type GuestEmailLang,
} from "@/lib/email/guest-email-layout";
import { hostInboxEmail } from "@/lib/email/host-inbox";
import { isAllowedExternalDocUrl } from "@/lib/lease-template-urls";

export type GuestReservationNotifyKind =
  | "stay_confirmed"
  | "payment_confirmed"
  | "stay_completed_survey"
  | "cancelled";

function surveyUrl(request: Request, publicId: string): string {
  let origin: string;
  try {
    origin = new URL(request.url).origin;
  } catch {
    origin =
      process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ?? "http://localhost:3000";
  }
  return `${origin}/survey/${encodeURIComponent(publicId)}`;
}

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

function paymentCopy(
  stayType: "short_stay" | "long_stay",
  totalAmount: number,
  depositAmount: number,
  currency: "MXN" | "USD",
  lang: GuestEmailLang
): string {
  const total = formatMoney(totalAmount, currency, lang);
  if (stayType === "long_stay") {
    const month = formatMoney(depositAmount, currency, lang);
    const due = formatMoney(depositAmount * 2, currency, lang);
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

/**
 * Notifica al huésped por correo (best-effort: sin API key no hace nada).
 * El idioma sigue el del formulario. Errores de envío se registran en consola.
 */
export async function sendGuestReservationNotify(args: {
  request: Request;
  kind: GuestReservationNotifyKind;
  guestName: string;
  guestEmail: string;
  publicId: string;
  reservationId: string;
  currency: "MXN" | "USD";
  locale?: GuestEmailLang;
  cancellationMessage?: string;
  checkIn?: string;
  checkOut?: string;
  nights?: number;
  guests?: number;
  totalAmount?: number;
  depositAmount?: number;
  stayType?: "short_stay" | "long_stay";
}): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.RESEND_FROM_EMAIL?.trim();
  if (!apiKey || !from) {
    return;
  }

  const lang = resolveGuestEmailLang(args.locale);
  const surveyLink = surveyUrl(args.request, args.publicId);
  const whatsapp = guestWhatsAppCta(lang, args.publicId);
  const name =
    args.guestName.trim() || (lang === "es" ? "huésped" : "guest");

  let subject: string;
  let text: string;
  let html: string;

  if (args.kind === "stay_confirmed") {
    const stayType = args.stayType === "long_stay" ? "long_stay" : "short_stay";
    const checkIn = args.checkIn ?? "";
    const checkOut = args.checkOut ?? "";
    const nights = args.nights ?? 0;
    const guests = args.guests ?? 0;
    const totalAmount = args.totalAmount ?? 0;
    const depositAmount = args.depositAmount ?? 0;
    const stay =
      stayType === "long_stay"
        ? lang === "es"
          ? "Estancia larga"
          : "Long stay"
        : lang === "es"
          ? "Estancia corta"
          : "Short stay";
    const checkInLabel = checkIn ? formatStayDate(checkIn, lang) : "";
    const checkOutLabel = checkOut ? formatStayDate(checkOut, lang) : "";
    const total = formatMoney(totalAmount, args.currency, lang);
    const templateUrl = leaseTemplateUrl(stayType, lang);
    const pay = paymentCopy(stayType, totalAmount, depositAmount, args.currency, lang);

    const copy =
      lang === "es"
        ? {
            subject: `Solicitud aprobada · ${args.publicId} · Casa Boho Coyoacán`,
            eyebrow: "Solicitud aprobada",
            title: "Tu estancia fue aprobada",
            greeting: `Hola ${name},`,
            intro:
              "Aprobamos tu solicitud. El anfitrión se pondrá en contacto contigo para coordinar el pago, la firma del contrato y tu llegada.",
            details: [
              { label: "Código", value: args.publicId },
              { label: "Tipo", value: stay },
              ...(checkInLabel ? [{ label: "Entrada", value: checkInLabel }] : []),
              ...(checkOutLabel ? [{ label: "Salida", value: checkOutLabel }] : []),
              ...(nights ? [{ label: "Noches", value: String(nights) }] : []),
              ...(guests ? [{ label: "Huéspedes", value: String(guests) }] : []),
              ...(totalAmount
                ? [{ label: "Total", value: `${total} ${args.currency}` }]
                : []),
            ],
            scheduleTitle: "Horario",
            schedule: "Entrada a partir de las 15:00. Salida antes de las 11:00.",
            paymentTitle: "Pago",
            contractTitle: "Contrato",
            contract:
              "El contrato se firma en persona con el anfitrión, normalmente el día de tu llegada, salvo que se acuerde otro procedimiento.",
            templateLabel: "Ver plantilla del contrato",
          }
        : {
            subject: `Request approved · ${args.publicId} · Casa Boho Coyoacán`,
            eyebrow: "Request approved",
            title: "Your stay was approved",
            greeting: `Hi ${name},`,
            intro:
              "We approved your request. The host will contact you to coordinate payment, contract signing, and arrival.",
            details: [
              { label: "Code", value: args.publicId },
              { label: "Stay type", value: stay },
              ...(checkInLabel ? [{ label: "Check-in", value: checkInLabel }] : []),
              ...(checkOutLabel ? [{ label: "Check-out", value: checkOutLabel }] : []),
              ...(nights ? [{ label: "Nights", value: String(nights) }] : []),
              ...(guests ? [{ label: "Guests", value: String(guests) }] : []),
              ...(totalAmount
                ? [{ label: "Total", value: `${total} ${args.currency}` }]
                : []),
            ],
            scheduleTitle: "Schedule",
            schedule: "Check-in after 3:00 pm. Check-out before 11:00 am.",
            paymentTitle: "Payment",
            contractTitle: "Contract",
            contract:
              "The contract is signed in person with the host, usually on arrival day, unless another process is agreed.",
            templateLabel: "View contract template",
          };

    subject = copy.subject;
    text = [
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
      pay,
      "",
      copy.contractTitle,
      copy.contract,
      ...(templateUrl ? [templateUrl] : []),
      "",
      whatsapp.textLine,
      "",
      "Casa Boho Coyoacán",
    ].join("\n");
    html = renderGuestEmailHtml({
      lang,
      preheader: copy.intro,
      eyebrow: copy.eyebrow,
      title: copy.title,
      greeting: copy.greeting,
      intro: copy.intro,
      details: copy.details,
      sections: [
        { title: copy.scheduleTitle, body: escapeHtml(copy.schedule) },
        { title: copy.paymentTitle, body: escapeHtml(pay) },
        {
          title: copy.contractTitle,
          body: escapeHtml(copy.contract),
          extraHtml: templateUrl
            ? `<p style="margin:14px 0 0;"><a href="${escapeHtml(templateUrl)}" style="color:#daa520;font-weight:700;text-decoration:none;">${escapeHtml(copy.templateLabel)}</a></p>`
            : "",
        },
      ],
      note: whatsapp.note,
      ctas: [{ href: whatsapp.href, label: whatsapp.label, tone: whatsapp.tone }],
    });
  } else if (args.kind === "payment_confirmed") {
    const copy =
      lang === "es"
        ? {
            subject: `Pago registrado · ${args.publicId} · Casa Boho Coyoacán`,
            eyebrow: "Pago registrado",
            title: "Recibimos tu pago",
            greeting: `Hola ${name},`,
            intro: `Registramos el pago de tu reservación ${args.publicId}. Gracias.`,
          }
        : {
            subject: `Payment received · ${args.publicId} · Casa Boho Coyoacán`,
            eyebrow: "Payment received",
            title: "We recorded your payment",
            greeting: `Hi ${name},`,
            intro: `We've recorded payment for your reservation ${args.publicId}. Thank you.`,
          };
    subject = copy.subject;
    text = [copy.greeting, "", copy.intro, "", whatsapp.textLine, "", "Casa Boho Coyoacán"].join("\n");
    html = renderGuestEmailHtml({
      lang,
      preheader: copy.intro,
      eyebrow: copy.eyebrow,
      title: copy.title,
      greeting: copy.greeting,
      intro: copy.intro,
      details: [{ label: lang === "es" ? "Código" : "Code", value: args.publicId }],
      sections: [],
      note: whatsapp.note,
      ctas: [{ href: whatsapp.href, label: whatsapp.label, tone: whatsapp.tone }],
    });
  } else if (args.kind === "stay_completed_survey") {
    const copy =
      lang === "es"
        ? {
            subject: `Tu estancia terminó · ${args.publicId} · Casa Boho Coyoacán`,
            eyebrow: "Estancia finalizada",
            title: "Gracias por tu visita",
            greeting: `Hola ${name},`,
            intro:
              "Tu reservación quedó registrada como finalizada. Si puedes dedicar un minuto, este formulario breve nos ayuda a conocer tu experiencia.",
            cta: "Responder encuesta",
            detailsLabel: "Código",
          }
        : {
            subject: `Your stay is complete · ${args.publicId} · Casa Boho Coyoacán`,
            eyebrow: "Stay completed",
            title: "Thank you for staying with us",
            greeting: `Hi ${name},`,
            intro:
              "Your reservation has been marked as completed. If you have a minute, this short form helps us learn about your experience.",
            cta: "Share feedback",
            detailsLabel: "Code",
          };
    subject = copy.subject;
    text = [
      copy.greeting,
      "",
      copy.intro,
      "",
      surveyLink,
      "",
      whatsapp.textLine,
      "",
      "Casa Boho Coyoacán",
    ].join("\n");
    html = renderGuestEmailHtml({
      lang,
      preheader: copy.intro,
      eyebrow: copy.eyebrow,
      title: copy.title,
      greeting: copy.greeting,
      intro: copy.intro,
      details: [{ label: copy.detailsLabel, value: args.publicId }],
      sections: [],
      note: whatsapp.note,
      ctas: [
        { href: surveyLink, label: copy.cta },
        { href: whatsapp.href, label: whatsapp.label, tone: whatsapp.tone },
      ],
    });
  } else {
    const reason = (args.cancellationMessage ?? "").trim();
    const copy =
      lang === "es"
        ? {
            subject: `Reservación cancelada · ${args.publicId} · Casa Boho Coyoacán`,
            eyebrow: "Reservación cancelada",
            title: "Tu reservación fue cancelada",
            greeting: `Hola ${name},`,
            intro: `Te informamos que tu reservación ${args.publicId} ha sido cancelada.`,
            reasonTitle: "Mensaje del anfitrión",
            detailsLabel: "Código",
          }
        : {
            subject: `Reservation cancelled · ${args.publicId} · Casa Boho Coyoacán`,
            eyebrow: "Reservation cancelled",
            title: "Your reservation was cancelled",
            greeting: `Hi ${name},`,
            intro: `Your reservation ${args.publicId} has been cancelled.`,
            reasonTitle: "Message from the host",
            detailsLabel: "Code",
          };
    subject = copy.subject;
    text = [
      copy.greeting,
      "",
      copy.intro,
      reason ? `\n${copy.reasonTitle}:\n${reason}\n` : "",
      whatsapp.textLine,
      "",
      "Casa Boho Coyoacán",
    ].join("\n");
    html = renderGuestEmailHtml({
      lang,
      preheader: copy.intro,
      eyebrow: copy.eyebrow,
      title: copy.title,
      greeting: copy.greeting,
      intro: copy.intro,
      details: [{ label: copy.detailsLabel, value: args.publicId }],
      sections: reason
        ? [
            {
              title: copy.reasonTitle,
              body: escapeHtml(reason).replace(/\n/g, "<br/>"),
            },
          ]
        : [],
      note: whatsapp.note,
      ctas: [{ href: whatsapp.href, label: whatsapp.label, tone: whatsapp.tone }],
    });
  }

  try {
    const resend = new Resend(apiKey);
    await resend.emails.send({
      from,
      to: [args.guestEmail.trim()],
      replyTo: hostInboxEmail(),
      subject,
      text,
      html,
    });
  } catch (e) {
    console.error("[guest-reservation-notify] Resend:", e);
  }
}
