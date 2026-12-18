import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { Logo } from "@/components/logo";
import { PublicAlertCard } from "@/components/public-alert-card";
import { SlotText } from "@/components/slot-text";
import { dashboardText } from "@/lib/i18n/dashboard";
import { pageLanguage } from "@/lib/languages";
import { loadPublicAlerts } from "@/lib/public-alerts-db";
import { TELEGRAM_CHANNEL_URL } from "@/lib/site";

// Rendered for each visitor's language; the alerts and translations behind it
// are cached 5 minutes (lib/public-alerts-db.ts), so visits do not hit the database.

const LIMIT = 30;

// Search engines (no language preference) get English: metadata stays English.
export const metadata: Metadata = {
  title: "Latest Solana protocol alerts · SolWatch",
  description:
    "What official Solana protocol pages announced lately, summarised by SolWatch's AI agent, each alert proven on Solana.",
  alternates: { canonical: "/alerts" },
};

export default async function PublicAlertsPage({ searchParams }: PageProps<"/alerts">) {
  const h = await headers();
  const { lang } = await searchParams;
  const language = pageLanguage({ query: lang, cookies: h.get("cookie"), acceptLanguage: h.get("accept-language") });
  const t = dashboardText(language);
  const alerts = await loadPublicAlerts(LIMIT, language);

  return (
    <main lang={language} className="mx-auto w-full max-w-3xl flex-1 px-5 py-8">
      <header className="flex items-center justify-between">
        <Link href="/">
          <Logo />
        </Link>
        <Link href="/login" className="rounded-full border border-border px-4 py-1.5 text-sm hover:border-sol-purple">
          {t.loginTitle}
        </Link>
      </header>

      <h1 className="mt-10 text-2xl font-semibold sm:text-3xl">{t.alertsTitle}</h1>
      <p className="mt-2 text-sm text-muted">{t.alertsIntro}</p>

      <div className="mt-6 rounded-2xl border border-border bg-surface p-4 text-sm sm:flex sm:items-center sm:justify-between sm:gap-4">
        <p className="text-muted">
          <SlotText
            text={t.alertsCta}
            slots={{
              telegram: (
                <a href={TELEGRAM_CHANNEL_URL} target="_blank" rel="noreferrer" className="text-sol-green hover:underline">
                  Telegram
                </a>
              ),
            }}
          />
        </p>
        <Link
          href="/login"
          className="mt-3 inline-block shrink-0 rounded-full bg-sol-purple px-4 py-2 font-medium text-white hover:bg-sol-violet sm:mt-0"
        >
          {t.homeStart}
        </Link>
      </div>

      {alerts === null && <p className="mt-8 text-sm text-muted">{t.alertsUnavailable}</p>}
      {alerts?.length === 0 && <p className="mt-8 text-sm text-muted">{t.alertsNone}</p>}

      <ul className="mt-6 space-y-3">
        {alerts?.map((a) => (
          <PublicAlertCard key={a.proof} alert={a} t={t} locale={language} />
        ))}
      </ul>
    </main>
  );
}
