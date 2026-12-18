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

/** Pure: the first language of an Accept-Language header that alerts can be written in ("fr-FR,fr;q=0.9" → "fr"). */
export function languageFromAcceptLanguage(header: string | null | undefined): LanguageCode | null {
  const ranked = (header ?? "")
    .split(",")
    .map((part, index) => {
      const [tag, ...params] = part.trim().split(";");
      const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
      return { code: tag.trim().toLowerCase().split("-")[0], q: q ? Number(q.slice(2)) : 1, index };
    })
    .filter((r) => r.q > 0)
    .sort((a, b) => b.q - a.q || a.index - b.index);
  return ranked.map((r) => r.code).find(isLanguageCode) ?? null;
}

/**
 * Pure: the language of a page anyone can open (sign-in, privacy): `?lang=`,
 * else the language picked on the home page or in the dashboard (cookie),
 * else the browser's, else English.
 */
export function pageLanguage(request: {
  query?: string | string[];
  cookies?: string | null;
  acceptLanguage?: string | null;
}): LanguageCode {
  const query = typeof request.query === "string" && isLanguageCode(request.query) ? request.query : null;
  return query ?? languageFromCookies(request.cookies ?? "") ?? languageFromAcceptLanguage(request.acceptLanguage) ?? "en";
}

/** Pure: the picked language in a `Cookie` header or `document.cookie`, if valid. */
export function languageFromCookies(cookies: string): LanguageCode | null {
  for (const part of cookies.split(";")) {
    const [name, value] = part.trim().split("=");
    if (name === LANGUAGE_COOKIE && value && isLanguageCode(value)) return value;
  }
  return null;
}
