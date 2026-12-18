"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { LANGUAGES, LANGUAGE_COOKIE, NATIVE_NAMES, languageFromCookies, type LanguageCode } from "@/lib/languages";

const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

function choose(code: LanguageCode) {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${LANGUAGE_COOKIE}=${code}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
  for (const listener of listeners) listener();
}

/**
 * Alert language picked before signing in. Kept in a cookie that the
 * dashboard saves to the new account; the server renders nothing selected
 * (it cannot read the choice during hydration without error #418).
 */
export function LanguagePicker() {
  const picked = useSyncExternalStore(
    subscribe,
    () => languageFromCookies(document.cookie),
    () => null,
  );
  return (
    <div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Alert language">
        {(Object.keys(LANGUAGES) as LanguageCode[]).map((code) => (
          <button
            key={code}
            type="button"
            lang={code}
            aria-pressed={picked === code}
            onClick={() => choose(code)}
            className={`rounded-full border px-3 py-1 text-sm transition-colors ${
              picked === code
                ? "border-sol-purple bg-sol-purple text-white"
                : "border-border text-muted hover:border-sol-purple hover:text-foreground"
            }`}
          >
            {NATIVE_NAMES[code]}
          </button>
        ))}
      </div>
      <p className="mt-4 text-sm text-muted">
        {picked ? (
          <Link href="/login" className="font-medium text-sol-green hover:underline">
            Start watching, alerts in {NATIVE_NAMES[picked]} →
          </Link>
        ) : (
          "Pick yours, then start watching. You can change it any time from your dashboard."
        )}
      </p>
    </div>
  );
}
