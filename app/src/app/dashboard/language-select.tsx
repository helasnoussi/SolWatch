"use client";

import { useTransition } from "react";
import { LANGUAGES } from "@/lib/languages";
import { setLanguage } from "./actions";

export function LanguageSelect({ value }: { value: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <label className="flex items-center gap-2 text-xs text-muted">
      Alert language
      <select
        name="language"
        value={value}
        disabled={pending}
        onChange={(e) => startTransition(() => setLanguage(e.target.value))}
        className="rounded-md border border-border bg-background px-2 py-1 text-foreground outline-none focus:border-sol-purple"
      >
        {Object.entries(LANGUAGES).map(([code, name]) => (
          <option key={code} value={code}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}
