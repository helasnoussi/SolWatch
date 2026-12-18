import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { PublicAlertCard } from "@/components/public-alert-card";
import { loadPublicAlerts } from "@/lib/public-alerts-db";
import { TELEGRAM_CHANNEL_URL } from "@/lib/site";

/** Rebuilt at most every 5 minutes, so visitors never hit the database directly. */
export const revalidate = 300;

const LIMIT = 30;

export const metadata: Metadata = {
  title: "Latest Solana protocol alerts · SolWatch",
  description:
    "What official Solana protocol pages announced lately, summarised by SolWatch's AI agent, each alert proven on Solana.",
  alternates: { canonical: "/alerts" },
};

export default async function PublicAlertsPage() {
  const alerts = await loadPublicAlerts(LIMIT);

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
          <PublicAlertCard key={a.proof} alert={a} />
        ))}
      </ul>
    </main>
  );
}
