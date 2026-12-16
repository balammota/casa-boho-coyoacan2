import { hostWhatsAppNumber } from "@/lib/email/host-inbox";

function digitsOnly(value: string): string {
  return value.replace(/[^\d]/g, "");
}

/**
 * Aviso por WhatsApp al anfitrión.
 * Usa WhatsApp Cloud API si hay token, o CallMeBot si hay API key.
 * Sin credenciales no envía: WhatsApp no permite mensajes automáticos solo con el número.
 */
export async function sendHostWhatsAppAlert(text: string): Promise<void> {
  const to = hostWhatsAppNumber();
  const body = text.trim();
  if (!to || !body) return;

  const cloudToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  if (cloudToken && phoneNumberId) {
    await sendViaCloudApi({ to, body, cloudToken, phoneNumberId });
    return;
  }

  const callMeBotKey = process.env.CALLMEBOT_APIKEY?.trim();
  if (callMeBotKey) {
    await sendViaCallMeBot({ to, body, apiKey: callMeBotKey });
    return;
  }

  console.warn(
    "[host-whatsapp] Aviso omitido: configura CALLMEBOT_APIKEY o WHATSAPP_ACCESS_TOKEN + WHATSAPP_PHONE_NUMBER_ID."
  );
}

async function sendViaCloudApi(args: {
  to: string;
  body: string;
  cloudToken: string;
  phoneNumberId: string;
}): Promise<void> {
  const template = process.env.WHATSAPP_INQUIRY_TEMPLATE?.trim();
  const payload = template
    ? {
        messaging_product: "whatsapp",
        to: args.to,
        type: "template",
        template: {
          name: template,
          language: { code: process.env.WHATSAPP_TEMPLATE_LANG?.trim() || "es" },
          components: [
            {
              type: "body",
              parameters: [{ type: "text", text: args.body.slice(0, 1024) }],
            },
          ],
        },
      }
    : {
        messaging_product: "whatsapp",
        to: args.to,
        type: "text",
        text: { preview_url: false, body: args.body.slice(0, 4096) },
      };

  try {
    const res = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(args.phoneNumberId)}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${args.cloudToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      }
    );
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      console.error("[host-whatsapp] Cloud API:", res.status, errText.slice(0, 400));
    }
  } catch (e) {
    console.error("[host-whatsapp] Cloud API:", e);
  }
}

async function sendViaCallMeBot(args: {
  to: string;
  body: string;
  apiKey: string;
}): Promise<void> {
  const phone = args.to.startsWith("+") ? args.to : `+${digitsOnly(args.to)}`;
  const url = new URL("https://api.callmebot.com/whatsapp.php");
  url.searchParams.set("phone", phone);
  url.searchParams.set("text", args.body.slice(0, 1500));
  url.searchParams.set("apikey", args.apiKey);

  try {
    const res = await fetch(url.toString(), { method: "GET", cache: "no-store" });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      console.error("[host-whatsapp] CallMeBot:", res.status, errText.slice(0, 400));
    }
  } catch (e) {
    console.error("[host-whatsapp] CallMeBot:", e);
  }
}

export function guestWhatsAppHref(phone: string): string | null {
  const digits = digitsOnly(phone);
  if (digits.length < 8) return null;
  return `https://wa.me/${digits}`;
}
