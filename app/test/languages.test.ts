import { describe, expect, it } from "vitest";
import { LANGUAGES, LANGUAGE_COOKIE, NATIVE_NAMES, languageFromCookies } from "@/lib/languages";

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
