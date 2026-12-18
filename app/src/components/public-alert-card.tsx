import Link from "next/link";
import { DASHBOARD_TEXT, type DashboardText } from "@/lib/i18n/dashboard";
import { fill } from "@/lib/i18n/fill";
import { categoryLabel, severityLabel } from "@/lib/i18n/labels";
import type { PublicAlert } from "@/lib/public-alerts";

const severityStyle: Record<number, string> = {
  1: "bg-sky-500/15 text-sky-300",
  2: "bg-amber-500/15 text-amber-300",
  3: "bg-red-500/20 text-red-300",
};

/** One alert about an official source, as shown on /alerts and the dashboard. */
export function PublicAlertCard({
  alert: a,
  heading: Heading = "h2",
  t = DASHBOARD_TEXT,
  locale = "en-GB",
}: {
  alert: PublicAlert;
  heading?: "h2" | "h3" | "h4";
  /** Interface text; English on /alerts. */
  t?: DashboardText;
  /** Language the detection date is written in. */
  locale?: string;
}) {
  return (
    <li className="rounded-2xl border border-border bg-surface p-4">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className={`rounded-full px-2 py-0.5 font-medium ${severityStyle[a.severity] ?? ""}`}>
          {severityLabel(t, a.severity)}
        </span>
        <span className="text-muted">{categoryLabel(t, a.category)}</span>
        {a.published?.older && (
          <span className="rounded-full bg-zinc-500/20 px-2 py-0.5 font-medium text-zinc-300">
            {fill(t.olderPost, { date: a.published.on })}
          </span>
        )}
        <time dateTime={a.detectedAt} className="ml-auto text-muted">
          {new Date(a.detectedAt).toLocaleString(locale, {
            dateStyle: "medium",
            timeStyle: "medium",
            timeZone: "UTC",
          })}{" "}
          UTC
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
          {fill(t.source, { source: a.source.label })}
        </a>
        <Link href={a.proof} className="text-sol-green hover:underline">
          {t.verifyProof}
        </Link>
        {a.translatedFrom && (
          // Only English alerts are translated (see missingTranslations).
          <span className="text-muted">{t.translatedFromEnglish}</span>
        )}
      </div>
    </li>
  );
}
