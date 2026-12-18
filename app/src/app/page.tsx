import Link from "next/link";
import { headers } from "next/headers";
import { LanguagePicker } from "@/components/language-picker";
import { SlotText } from "@/components/slot-text";
import { dashboardText, type DashboardTextKey } from "@/lib/i18n/dashboard";
import { languageFromCookies, pageLanguage } from "@/lib/languages";
import { Logo } from "@/components/logo";
import { TELEGRAM_CHANNEL_URL } from "@/lib/site";
import { SOLWATCH_PROGRAM_ADDRESS, explorerAddress } from "@/lib/solana/program";

/** The four steps; `by` names the services, the same in every language. */
const steps: { title: DashboardTextKey; text: DashboardTextKey; by: string }[] = [
  { title: "homeStepWatch", text: "homeStepWatchText", by: "Firecrawl change tracking" },
  { title: "homeStepJudge", text: "homeStepJudgeText", by: "Claude" },
  { title: "homeStepHear", text: "homeStepHearText", by: "ElevenLabs + Supabase Realtime" },
  { title: "homeStepVerify", text: "homeStepVerifyText", by: "Anchor program on devnet" },
];

export default async function Home({ searchParams }: PageProps<"/">) {
  // The language picked below, else the browser's: crawlers (no preference) get English.
  const h = await headers();
  const { lang } = await searchParams;
  const language = pageLanguage({ query: lang, cookies: h.get("cookie"), acceptLanguage: h.get("accept-language") });
  const t = dashboardText(language);
  return (
    <main lang={language} className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-5 py-8">
      <header className="flex items-center justify-between">
        <Logo />
        <nav className="flex items-center gap-4 text-sm">
          <Link href="/alerts" className="text-muted hover:text-foreground">
            {t.homeLatestAlerts}
          </Link>
          <Link href="/login" className="rounded-full border border-border px-4 py-1.5 hover:border-sol-purple">
            {t.loginTitle}
          </Link>
        </nav>
      </header>

      <section className="py-20 text-center sm:py-28">
        <h1 className="mx-auto max-w-3xl text-4xl font-semibold tracking-tight sm:text-6xl">
          <SlotText
            text={t.homeTitle}
            slots={{ protocols: <span className="sol-gradient-text">{t.homeTitleProtocols}</span> }}
          />
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg text-muted">{t.homeIntro}</p>
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <Link href="/login" className="rounded-full bg-sol-purple px-6 py-3 font-medium text-white hover:bg-sol-violet">
            {t.homeStart}
          </Link>
          <a
            href={explorerAddress(SOLWATCH_PROGRAM_ADDRESS)}
            target="_blank"
            rel="noreferrer"
            className="rounded-full border border-border px-6 py-3 font-medium hover:border-sol-green"
          >
            {t.homeProgram}
          </a>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((s, i) => (
          <div key={s.title} className="rounded-2xl border border-border bg-surface p-5">
            <div className="font-mono text-xs text-sol-green">0{i + 1}</div>
            <h2 className="mt-2 text-lg font-semibold">{t[s.title]}</h2>
            <p className="mt-2 text-sm text-muted">{t[s.text]}</p>
            <p className="mt-4 text-xs text-sol-purple">{s.by}</p>
          </div>
        ))}
      </section>

      <section className="mt-4 rounded-2xl border border-border bg-surface p-5">
        <div className="font-mono text-xs text-sol-green">{t.homeLanguageTag}</div>
        <h2 className="mt-2 text-lg font-semibold">{t.homeLanguageTitle}</h2>
        <p className="mt-2 mb-4 max-w-2xl text-sm text-muted">{t.homeLanguageText}</p>
        <LanguagePicker
          initial={languageFromCookies(h.get("cookie") ?? "")}
          t={{ label: t.alertLanguage, hint: t.homePickHint, startIn: t.homeStartIn }}
        />
      </section>

      <section className="mt-4 rounded-2xl border border-border bg-surface p-5 sm:flex sm:items-center sm:justify-between sm:gap-6">
        <div>
          <div className="font-mono text-xs text-sol-green">{t.homeTelegramTag}</div>
          <h2 className="mt-2 text-lg font-semibold">{t.homeTelegramTitle}</h2>
          <p className="mt-2 max-w-xl text-sm text-muted">{t.homeTelegramText}</p>
        </div>
        <div className="mt-4 flex shrink-0 flex-wrap gap-2 sm:mt-0 sm:flex-col">
          <a
            href={TELEGRAM_CHANNEL_URL}
            target="_blank"
            rel="noreferrer"
            className="rounded-full bg-sol-purple px-4 py-2 text-center text-sm font-medium text-white hover:bg-sol-violet"
          >
            {t.homeJoinChannel}
          </a>
          <Link
            href="/login"
            className="rounded-full border border-border px-4 py-2 text-center text-sm font-medium hover:border-sol-green"
          >
            {t.homePersonalAlerts}
          </Link>
        </div>
      </section>

      <section className="mt-4 rounded-2xl border border-border bg-surface p-5 sm:flex sm:items-center sm:justify-between sm:gap-6">
        <div>
          <div className="font-mono text-xs text-sol-green">{t.homeAgentsTag}</div>
          <h2 className="mt-2 text-lg font-semibold">{t.homeAgentsTitle}</h2>
          <p className="mt-2 max-w-xl text-sm text-muted">{t.homeAgentsText}</p>
        </div>
        <code className="mt-4 block overflow-x-auto whitespace-nowrap rounded-lg border border-border px-3 py-2 font-mono text-xs text-muted sm:mt-0">
          GET /api/x402/alerts → 402 Payment Required
        </code>
      </section>

      <footer className="mt-auto pt-16 text-center text-xs text-muted">
        <SlotText
          text={t.homeFooterProgram}
          slots={{ address: <span className="font-mono">{SOLWATCH_PROGRAM_ADDRESS}</span> }}
        />{" "}
        ·{" "}
        <Link href="/privacy" className="hover:underline">
          {t.privacyTitle}
        </Link>
      </footer>
    </main>
  );
}
