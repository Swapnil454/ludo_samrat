/**
 * Supported languages matching the LUDO सम्राट Settings Language Picker.
 * Zero extra bundled fonts or native libs — Android renders every script natively via Noto fonts.
 */

export type LangCode =
  | 'en'
  | 'hi'
  | 'mr'
  | 'bn'
  | 'gu'
  | 'ta'
  | 'te'
  | 'ml'
  | 'kn'
  | 'id'
  | 'fr'
  | 'de'
  | 'ar'
  | 'es'
  | 'it';

export interface LanguageOption {
  code: LangCode;
  nativeLabel: string;
  englishName: string;
  rtl?: boolean;
}

export const DEFAULT_LANG: LangCode = 'en';

export const LANGUAGES: readonly LanguageOption[] = [
  { code: 'en', nativeLabel: 'English', englishName: 'English' },
  { code: 'hi', nativeLabel: 'हिंदी (Hindi)', englishName: 'Hindi' },
  { code: 'mr', nativeLabel: 'मराठी (Marathi)', englishName: 'Marathi' },
  { code: 'bn', nativeLabel: 'বাংলা (Bengali)', englishName: 'Bengali' },
  { code: 'gu', nativeLabel: 'ગુજરાતી (Gujarati)', englishName: 'Gujarati' },
  { code: 'ta', nativeLabel: 'தமிழ் (Tamil)', englishName: 'Tamil' },
  { code: 'te', nativeLabel: 'తెలుగు (Telugu)', englishName: 'Telugu' },
  { code: 'ml', nativeLabel: 'മലയാളം (Malayalam)', englishName: 'Malayalam' },
  { code: 'kn', nativeLabel: 'ಕನ್ನಡ (Kannada)', englishName: 'Kannada' },
  { code: 'id', nativeLabel: 'Bahasa Indonesia', englishName: 'Indonesian' },
  { code: 'fr', nativeLabel: 'Français (French)', englishName: 'French' },
  { code: 'de', nativeLabel: 'Deutsch (German)', englishName: 'German' },
  { code: 'ar', nativeLabel: 'عربي (Arabic)', englishName: 'Arabic', rtl: true },
  { code: 'es', nativeLabel: 'Español (Spanish)', englishName: 'Spanish' },
  { code: 'it', nativeLabel: 'Italiano (Italian)', englishName: 'Italian' },
] as const;

export function getLanguageOption(code?: string | null): LanguageOption {
  return LANGUAGES.find(l => l.code === code) ?? LANGUAGES[0];
}
