import { hostWhatsAppHref } from "@/lib/email/host-inbox";

export type GuestEmailLang = "es" | "en";

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function resolveGuestEmailLang(value: unknown): GuestEmailLang {
  return value === "en" ? "en" : "es";
}

type DetailRow = { label: string; value: string };

type EmailSection = {
  title: string;
  body: string;
  extraHtml?: string;
};

type Cta = { href: string; label: string; tone?: "gold" | "whatsapp" };

export function guestEmailButton(
  href: string,
  label: string,
  tone: "gold" | "whatsapp" = "gold"
): string {
  const background = tone === "whatsapp" ? "#25D366" : "#daa520";
  return `<a href="${escapeHtml(href)}" style="display:inline-block;background:${background};color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:700;font-size:14px;letter-spacing:0.02em;">${escapeHtml(label)}</a>`;
}

export function guestWhatsAppPrompt(lang: GuestEmailLang, publicId: string): string {
  return lang === "es"
    ? `Hola, tengo una pregunta sobre mi solicitud ${publicId}.`
    : `Hi, I have a question about my request ${publicId}.`;
}

export function guestWhatsAppCta(
  lang: GuestEmailLang,
  publicId: string
): { href: string; label: string; tone: "whatsapp"; note: string; textLine: string } {
  const href = hostWhatsAppHref(guestWhatsAppPrompt(lang, publicId));
  const label = lang === "es" ? "Contactar por WhatsApp" : "Contact on WhatsApp";
  const note =
    lang === "es"
      ? "Si tienes alguna pregunta, escríbeme por WhatsApp."
      : "If you have any questions, message me on WhatsApp.";
  return {
    href,
    label,
    tone: "whatsapp",
    note,
    textLine: `${note} ${href}`,
  };
}

export function renderGuestEmailHtml(args: {
  lang: GuestEmailLang;
  preheader: string;
  eyebrow: string;
  title: string;
  greeting: string;
  intro: string;
  details: DetailRow[];
  sections: EmailSection[];
  note?: string;
  ctas?: Cta[];
}): string {
  const footer =
    args.lang === "es"
      ? "Casa Boho Coyoacán · Coyoacán, Ciudad de México"
      : "Casa Boho Coyoacán · Coyoacán, Mexico City";

  const detailCell = (row: DetailRow) => `
            <div style="color:#7a6a66;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;margin:0 0 4px;">${escapeHtml(row.label)}</div>
            <div style="color:#363636;font-size:15px;font-weight:700;line-height:1.35;">${escapeHtml(row.value)}</div>`;

  const detailsHtml = [];
  if (args.details.length === 1) {
    detailsHtml.push(`
        <tr>
          <td colspan="2" style="padding:14px 0;vertical-align:top;">${detailCell(args.details[0])}</td>
        </tr>`);
  } else {
    for (let i = 0; i < args.details.length; i += 2) {
      const left = args.details[i];
      const right = args.details[i + 1];
      const border = i === 0 ? "0" : "1px solid #f0e4e1";
      if (!right) {
        detailsHtml.push(`
        <tr>
          <td colspan="2" style="padding:14px 0;border-top:${border};vertical-align:top;">${detailCell(left)}</td>
        </tr>`);
      } else {
        detailsHtml.push(`
        <tr>
          <td width="50%" style="padding:14px 12px 14px 0;border-top:${border};vertical-align:top;">${detailCell(left)}</td>
          <td width="50%" style="padding:14px 0 14px 12px;border-top:${border};vertical-align:top;">${detailCell(right)}</td>
        </tr>`);
      }
    }
  }
  const detailsRows = detailsHtml.join("");

  const sectionsHtml = args.sections
    .map(
      (section) => `
        <tr>
          <td style="padding:0 0 16px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff8f7;border:1px solid #f0e4e1;border-radius:18px;">
              <tr>
                <td style="padding:18px 20px;">
                  <p style="margin:0 0 8px;color:#daa520;font-size:11px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;">${escapeHtml(section.title)}</p>
                  <p style="margin:0;color:#363636;font-size:15px;line-height:1.6;">${section.body}</p>
                  ${section.extraHtml ?? ""}
                </td>
              </tr>
            </table>
          </td>
        </tr>`
    )
    .join("");

  const ctasHtml = (args.ctas ?? [])
    .map(
      (cta) =>
        `<div style="margin:8px 8px 0 0;display:inline-block;">${guestEmailButton(cta.href, cta.label, cta.tone)}</div>`
    )
    .join("");

  return `
<!DOCTYPE html>
<html lang="${args.lang}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Casa Boho Coyoacán</title>
  </head>
  <body style="margin:0;padding:0;background:#f6efed;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(args.preheader)}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6efed;padding:28px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:24px;overflow:hidden;border:1px solid #eadfdb;">
            <tr>
              <td style="background:#363636;padding:28px 32px 24px;">
                <p style="margin:0 0 8px;color:#daa520;font-size:11px;font-weight:700;letter-spacing:0.2em;text-transform:uppercase;">${escapeHtml(args.eyebrow)}</p>
                <h1 style="margin:0;color:#ffffff;font-family:Georgia,'Times New Roman',serif;font-size:28px;line-height:1.2;font-weight:600;">Casa Boho Coyoacán</h1>
              </td>
            </tr>
            <tr>
              <td style="height:6px;background:#daa520;font-size:0;line-height:0;">&nbsp;</td>
            </tr>
            <tr>
              <td style="padding:28px 32px 8px;font-family:Georgia,'Times New Roman',serif;">
                <h2 style="margin:0 0 12px;color:#363636;font-size:24px;line-height:1.3;font-weight:600;">${escapeHtml(args.title)}</h2>
              </td>
            </tr>
            <tr>
              <td style="padding:0 32px 8px;font-family:Arial,Helvetica,sans-serif;color:#363636;font-size:16px;line-height:1.65;">
                <p style="margin:0 0 12px;">${escapeHtml(args.greeting)}</p>
                <p style="margin:0 0 20px;">${escapeHtml(args.intro)}</p>
              </td>
            </tr>
            <tr>
              <td style="padding:0 32px 20px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff8f7;border-radius:18px;border:1px solid #f0e4e1;">
                  <tr>
                    <td style="padding:8px 20px 10px;font-family:Arial,Helvetica,sans-serif;">
                      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                        ${detailsRows}
                      </table>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:0 32px;font-family:Arial,Helvetica,sans-serif;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                  ${sectionsHtml}
                </table>
              </td>
            </tr>
            ${
              args.note
                ? `<tr><td style="padding:0 32px 18px;font-family:Arial,Helvetica,sans-serif;color:#6b5c58;font-size:13px;line-height:1.55;">${escapeHtml(args.note)}</td></tr>`
                : ""
            }
            ${
              ctasHtml
                ? `<tr><td style="padding:0 32px 24px;font-family:Arial,Helvetica,sans-serif;">${ctasHtml}</td></tr>`
                : ""
            }
            <tr>
              <td style="padding:18px 32px 28px;border-top:1px solid #f0e4e1;font-family:Arial,Helvetica,sans-serif;color:#8a7874;font-size:12px;line-height:1.5;">
                ${escapeHtml(footer)}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>
  `.trim();
}
