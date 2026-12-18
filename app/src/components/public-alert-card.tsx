import Link from "next/link";
import { CATEGORY_LABELS, SEVERITY_LABELS, type Category } from "@/lib/categories";
import { LANGUAGES, isLanguageCode } from "@/lib/languages";
import type { PublicAlert } from "@/lib/public-alerts";

const severityStyle: Record<number, string> = {
  1: "bg-sky-500/15 text-sky-300",
  2: "bg-amber-500/15 text-amber-300",
  3: "bg-red-500/20 text-red-300",
};

/** One alert about an official source, as shown on /alerts and the dashboard. */
export function PublicAlertCard({ alert: a, heading: Heading = "h2" }: { alert: PublicAlert; heading?: "h2" | "h3" | "h4" }) {
  return (
    <li className="rounded-2xl border border-border bg-surface p-4">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className={`rounded-full px-2 py-0.5 font-medium ${severityStyle[a.severity] ?? ""}`}>
          {SEVERITY_LABELS[a.severity] ?? a.severity}
        </span>
        <span className="text-muted">{CATEGORY_LABELS[a.category as Category] ?? a.category}</span>
        {a.published?.older && (
          <span className="rounded-full bg-zinc-500/20 px-2 py-0.5 font-medium text-zinc-300">
            Older post · {a.published.on}
          </span>
        )}
        <time dateTime={a.detectedAt} className="ml-auto text-muted">
          {new Date(a.detectedAt).toUTCString().replace(" GMT", " UTC")}
        </time>
      </div>
      <Heading className="mt-2 font-semibold" lang={a.language}>
        {a.title}
      </Heading>
      <p className="mt-1 text-sm text-muted" lang={a.language}>
        {a.summary}
      </p>
      <div className="mt-3 flex flex-wrap gap-3 text-xs">
        <a href={a.source.url} target="_blank" rel="noreferrer" className="text-muted hover:underline">
          Source: {a.source.label} ↗
        </a>
        <Link href={a.proof} className="text-sol-green hover:underline">
          ✓ Verify on-chain proof
        </Link>
        {a.translatedFrom && (
          <span className="text-muted">
            Translated from {isLanguageCode(a.translatedFrom) ? LANGUAGES[a.translatedFrom] : a.translatedFrom}: the
            proof covers the original
          </span>
        )}
      </div>
    </li>
  );
}
