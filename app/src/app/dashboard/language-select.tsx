"use client";

import { useTransition } from "react";
import { NATIVE_NAMES } from "@/lib/languages";
import { setLanguage } from "./actions";

export function LanguageSelect({ value, label }: { value: string; label: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <label className="flex items-center gap-2 text-xs text-muted">
      {label}
      <select
        name="language"
        value={value}
        disabled={pending}
        onChange={(e) => startTransition(() => setLanguage(e.target.value))}
        className="rounded-md border border-border bg-background px-2 py-1 text-foreground outline-none focus:border-sol-purple"
      >
        {Object.entries(NATIVE_NAMES).map(([code, name]) => (
          <option key={code} value={code}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}
