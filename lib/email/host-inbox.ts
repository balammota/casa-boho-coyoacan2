/** Bandeja del anfitrión para solicitudes y avisos. */
export const DEFAULT_HOST_INBOX_EMAIL = "motac.balam@gmail.com";

/** Número de WhatsApp del anfitrión, solo dígitos con código de país. */
export const DEFAULT_HOST_WHATSAPP = "17252606690";

export function hostInboxEmail(): string {
  return process.env.BOOKING_INBOX_EMAIL?.trim() || DEFAULT_HOST_INBOX_EMAIL;
}

export function hostWhatsAppNumber(): string {
  const raw = process.env.HOST_WHATSAPP_TO?.trim() || DEFAULT_HOST_WHATSAPP;
  return raw.replace(/[^\d]/g, "") || DEFAULT_HOST_WHATSAPP;
}

export function hostWhatsAppHref(message?: string): string {
  const url = new URL(`https://wa.me/${hostWhatsAppNumber()}`);
  const text = message?.trim();
  if (text) url.searchParams.set("text", text);
  return url.toString();
}
