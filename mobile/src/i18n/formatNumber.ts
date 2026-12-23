import type { LangCode } from './languages';

/**
 * Tiny zero-dependency localized numeral converter (~0.4 KB).
 * Turns `2750` -> `२,७५०` (Hindi/Marathi), `২,৭৫০` (Bengali), `૨,૭૫૦` (Gujarati), `٢,٧٥٠` (Arabic), etc.
 * Uses Latin digits for European & Indonesian locales.
 */
const ZERO_CODE: Partial<Record<LangCode, number>> = {
  hi: 0x0966, // Devanagari ०
  mr: 0x0966, // Devanagari ०
  bn: 0x09e6, // Bengali ০
  gu: 0x0ae6, // Gujarati ૦
  ar: 0x0660, // Arabic-Indic ٠
};

export function formatLocalizedNumber(value: number, lang: LangCode): string {
  const safe = Number.isFinite(value) ? value : 0;
  const formatted = safe.toLocaleString('en-IN');
  const zero = ZERO_CODE[lang];
  if (!zero) {
    return safe.toLocaleString();
  }
  return formatted.replace(/[0-9]/g, ch => String.fromCharCode(zero + Number(ch)));
}
