"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSyncExternalStore } from "react";
import { fill } from "@/lib/i18n/fill";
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
 * dashboard saves to the new account. The server reads the same cookie
 * (`initial`), so both sides render the same choice (no error #418), and the
 * page is rendered again in the picked language.
 */
export function LanguagePicker({
  initial,
  t,
}: {
  initial: LanguageCode | null;
  t: { label: string; hint: string; startIn: string };
}) {
  const router = useRouter();
  const picked = useSyncExternalStore(
    subscribe,
    () => languageFromCookies(document.cookie),
    () => initial,
  );
  return (
    <div>
      <div className="flex flex-wrap gap-2" role="group" aria-label={t.label}>
        {(Object.keys(LANGUAGES) as LanguageCode[]).map((code) => (
          <button
            key={code}
            type="button"
            lang={code}
            aria-pressed={picked === code}
            onClick={() => {
              choose(code);
              // A ?lang= in the address would win over the new choice: drop it.
              if (new URLSearchParams(window.location.search).has("lang")) router.replace("/", { scroll: false });
              else router.refresh();
            }}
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
            {fill(t.startIn, { language: NATIVE_NAMES[picked] })}
          </Link>
        ) : (
          t.hint
        )}
      </p>
    </div>
  );
}
