import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { CATEGORY_LABELS, SEVERITY_LABELS, type Category } from "@/lib/categories";
import { pickPublicAlerts, type PublicAlert, type PublicAlertRow } from "@/lib/public-alerts";
import { TELEGRAM_CHANNEL_URL } from "@/lib/site";
import { OFFICIAL_SOURCES } from "@/lib/suggested-sources";
import { createSupabaseAdmin } from "@/lib/supabase/admin";

/** Rebuilt at most every 5 minutes, so visitors never hit the database directly. */
export const revalidate = 300;

const LIMIT = 30;

export const metadata: Metadata = {
  title: "Latest Solana protocol alerts · SolWatch",
  description:
    "What official Solana protocol pages announced lately, summarised by SolWatch's AI agent, each alert proven on Solana.",
  alternates: { canonical: "/alerts" },
};

const severityStyle: Record<number, string> = {
  1: "bg-sky-500/15 text-sky-300",
  2: "bg-amber-500/15 text-amber-300",
  3: "bg-red-500/20 text-red-300",
};

async function loadAlerts(): Promise<PublicAlert[] | null> {
  try {
    const admin = createSupabaseAdmin();
    const { data, error } = await admin
      .from("alerts")
      .select("user_id, title, summary, severity, category, created_at, published_on, content_hash, tx_signature, alert_pda, watches!inner(url)")
      .in(
        "watches.url",
        OFFICIAL_SOURCES.map((s) => s.url),
      )
      .not("tx_signature", "is", null)
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw error;

    const userIds = [...new Set((data ?? []).map((r) => r.user_id as string))];
    const { data: profiles } = await admin.from("profiles").select("user_id, language").in("user_id", userIds);
    const languageOf = new Map((profiles ?? []).map((p) => [p.user_id as string, p.language as string]));

    const rows: PublicAlertRow[] = (data ?? []).map(({ user_id, watches, ...row }) => ({
      ...row,
      source: (watches as unknown as { url: string }).url,
      language: languageOf.get(user_id as string) ?? "en",
    }));
    return pickPublicAlerts(rows, LIMIT);
  } catch (e) {
    console.error("Public alerts unavailable:", e);
    return null;
  }
}

export default async function PublicAlertsPage() {
  const alerts = await loadAlerts();

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-8">
      <header className="flex items-center justify-between">
        <Link href="/">
          <Logo />
        </Link>
        <Link href="/login" className="rounded-full border border-border px-4 py-1.5 text-sm hover:border-sol-purple">
          Sign in
        </Link>
      </header>

      <h1 className="mt-10 text-2xl font-semibold sm:text-3xl">Latest Solana protocol alerts</h1>
      <p className="mt-2 text-sm text-muted">
        What official Solana protocol pages announced lately, summarised by SolWatch&apos;s AI agent. Each alert is
        anchored on Solana devnet: open its proof to check it was not edited after the fact.
      </p>

      <div className="mt-6 rounded-2xl border border-border bg-surface p-4 text-sm sm:flex sm:items-center sm:justify-between sm:gap-4">
        <p className="text-muted">
          Get these alerts spoken aloud, in your language, the moment a page changes. Or follow them on{" "}
          <a href={TELEGRAM_CHANNEL_URL} target="_blank" rel="noreferrer" className="text-sol-green hover:underline">
            Telegram
          </a>
          .
        </p>
        <Link
          href="/login"
          className="mt-3 inline-block shrink-0 rounded-full bg-sol-purple px-4 py-2 font-medium text-white hover:bg-sol-violet sm:mt-0"
        >
          Start watching
        </Link>
      </div>

      {alerts === null && <p className="mt-8 text-sm text-muted">Alerts are unavailable right now. Try again in a few minutes.</p>}
      {alerts?.length === 0 && <p className="mt-8 text-sm text-muted">No alerts yet.</p>}

      <ul className="mt-6 space-y-3">
        {alerts?.map((a) => (
          <li key={a.proof} className="rounded-2xl border border-border bg-surface p-4">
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
            <h2 className="mt-2 font-semibold" lang={a.language}>
              {a.title}
            </h2>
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
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
