import { describe, expect, it } from "vitest";
import {
  LANGUAGES,
  LANGUAGE_COOKIE,
  NATIVE_NAMES,
  languageFromAcceptLanguage,
  languageFromCookies,
  pageLanguage,
} from "@/lib/languages";

describe("language picked before sign-in", () => {
  it("is read from a Cookie header or document.cookie", () => {
    expect(languageFromCookies(`${LANGUAGE_COOKIE}=fr`)).toBe("fr");
    expect(languageFromCookies(`sb-x-auth-token=base64-abc; ${LANGUAGE_COOKIE}=ja; other=1`)).toBe("ja");
  });

  it("ignores missing, unknown or look-alike cookies", () => {
    expect(languageFromCookies("")).toBeNull();
    expect(languageFromCookies(`${LANGUAGE_COOKIE}=xx`)).toBeNull();
    expect(languageFromCookies(`${LANGUAGE_COOKIE}=`)).toBeNull();
    expect(languageFromCookies(`not_${LANGUAGE_COOKIE}=fr`)).toBeNull();
  });

  it("has a native name for every supported language", () => {
    expect(Object.keys(NATIVE_NAMES).sort()).toEqual(Object.keys(LANGUAGES).sort());
  });
});

describe("language of pages opened without an account", () => {
  it("reads the browser's preferred language that alerts exist in", () => {
    expect(languageFromAcceptLanguage("fr-FR,fr;q=0.9,en-US;q=0.8,en;q=0.7")).toBe("fr");
    expect(languageFromAcceptLanguage("nl-NL,nl;q=0.9,de;q=0.8")).toBe("de");
    expect(languageFromAcceptLanguage("en;q=0.5,ja")).toBe("ja");
    expect(languageFromAcceptLanguage("es;q=0,it")).toBe("it");
    expect(languageFromAcceptLanguage("nl")).toBeNull();
    expect(languageFromAcceptLanguage(null)).toBeNull();
  });

  it("prefers ?lang=, then the picked language, then the browser's, else English", () => {
    const cookies = `${LANGUAGE_COOKIE}=es`;
    expect(pageLanguage({ query: "en", cookies, acceptLanguage: "fr" })).toBe("en");
    expect(pageLanguage({ query: "xx", cookies, acceptLanguage: "fr" })).toBe("es");
    expect(pageLanguage({ cookies: "", acceptLanguage: "fr" })).toBe("fr");
    expect(pageLanguage({})).toBe("en");
  });
});
