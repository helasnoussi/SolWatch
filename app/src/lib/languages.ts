// Languages the agent can write and speak alerts in (Claude writes, ElevenLabs reads).
export const LANGUAGES = {
  en: "English",
  fr: "French",
  es: "Spanish",
  de: "German",
  pt: "Portuguese",
  it: "Italian",
  tr: "Turkish",
  hi: "Hindi",
  ja: "Japanese",
  ko: "Korean",
  zh: "Chinese",
  ar: "Arabic",
} as const;

export type LanguageCode = keyof typeof LANGUAGES;

export const isLanguageCode = (code: string): code is LanguageCode => code in LANGUAGES;

/** Each language written in itself, for pickers shown before sign-in. */
export const NATIVE_NAMES: Record<LanguageCode, string> = {
  en: "English",
  fr: "Français",
  es: "Español",
  de: "Deutsch",
  pt: "Português",
  it: "Italiano",
  tr: "Türkçe",
  hi: "हिन्दी",
  ja: "日本語",
  ko: "한국어",
  zh: "中文",
  ar: "العربية",
};

/**
 * Alert language picked on the home page before having an account. The
 * dashboard saves it to the profile on the first visit, when the account has
 * no language of its own yet.
 */
export const LANGUAGE_COOKIE = "solwatch_lang";

/** Pure: the picked language in a `Cookie` header or `document.cookie`, if valid. */
export function languageFromCookies(cookies: string): LanguageCode | null {
  for (const part of cookies.split(";")) {
    const [name, value] = part.trim().split("=");
    if (name === LANGUAGE_COOKIE && value && isLanguageCode(value)) return value;
  }
  return null;
}
