import {
  resolveGuestEmailLang,
  type GuestEmailLang,
} from "@/lib/email/guest-email-layout";

const NOTES_PREFIX = /^\[guest_locale:(es|en)\](?:\r?\n)?/;

export function encodeGuestLocaleNotes(
  locale: GuestEmailLang,
  message: string | null | undefined
): string {
  const tag = `[guest_locale:${locale}]`;
  const body = (message ?? "").trim();
  return body ? `${tag}\n${body}` : tag;
}

export function parseGuestLocaleNotes(notes: string | null | undefined): {
  locale: GuestEmailLang | null;
  notes: string | null;
} {
  const raw = (notes ?? "").trim();
  if (!raw) return { locale: null, notes: null };
  const match = raw.match(NOTES_PREFIX);
  if (!match) return { locale: null, notes: notes ?? null };
  const rest = raw.slice(match[0].length).trim();
  return {
    locale: match[1] as GuestEmailLang,
    notes: rest || null,
  };
}

export function stripGuestLocaleNotes(notes: string | null | undefined): string | null {
  return parseGuestLocaleNotes(notes).notes;
}

export function resolveReservationGuestLocale(args: {
  stored?: unknown;
  notes?: string | null;
  currency?: unknown;
}): GuestEmailLang {
  if (args.stored === "en" || args.stored === "es") return args.stored;
  const fromNotes = parseGuestLocaleNotes(args.notes).locale;
  if (fromNotes) return fromNotes;
  if (args.currency === "USD") return "en";
  return resolveGuestEmailLang(args.stored);
}
