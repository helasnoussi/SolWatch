"use client";

import { useTransition } from "react";
import { WATCH_LIMIT_MESSAGE } from "@/lib/limits";
import { SUGGESTED_SOURCES } from "@/lib/suggested-sources";
import { addSuggestedWatch } from "./actions";

export function SuggestedSources({ watchedUrls, full }: { watchedUrls: string[]; full: boolean }) {
  const [pending, startTransition] = useTransition();
  const available = SUGGESTED_SOURCES.filter((s) => !watchedUrls.includes(s.url));
  if (available.length === 0) return null;

  return (
    <details className="mt-3 rounded-2xl border border-border bg-surface p-4" open={watchedUrls.length === 0}>
      <summary className="cursor-pointer text-sm font-medium">Suggested official Solana sources</summary>
      {full && <p className="mt-2 text-xs text-amber-300">{WATCH_LIMIT_MESSAGE}</p>}
      <ul className="mt-3 space-y-2">
        {available.map((s) => (
          <li key={s.url} className="flex items-center gap-3 text-sm">
            <div className="min-w-0 flex-1">
              <div className="truncate">{s.label}</div>
              <div className="truncate text-xs text-muted">
                {s.kind} · {s.url.replace(/^https:\/\//, "")}
              </div>
            </div>
            <button
              onClick={() => startTransition(() => addSuggestedWatch(s.url))}
              disabled={pending || full}
              className="shrink-0 rounded-full border border-border px-3 py-1 text-xs hover:border-sol-purple disabled:opacity-50"
            >
              + Watch
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}
