import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { SlotText } from "@/components/slot-text";
import { dashboardText, type DashboardText } from "@/lib/i18n/dashboard";
import { pageLanguage } from "@/lib/languages";

const CONTACT = "contact@solwatchapp.com";
const UPDATED = "2027-01-02";

/** Each service that receives data, and exactly what it receives. */
const SERVICES: { name: string; role: keyof DashboardText }[] = [
  { name: "Supabase", role: "privacyServiceSupabase" },
  { name: "Vercel", role: "privacyServiceVercel" },
  { name: "Brevo", role: "privacyServiceBrevo" },
  { name: "Porkbun, Google (Gmail)", role: "privacyServiceEmail" },
  { name: "Firecrawl", role: "privacyServiceFirecrawl" },
  { name: "Anthropic (Claude)", role: "privacyServiceAnthropic" },
  { name: "ElevenLabs", role: "privacyServiceElevenLabs" },
  { name: "Telegram", role: "privacyServiceTelegram" },
  { name: "Solana", role: "privacyServiceSolana" },
];

/** Sign-in page, dashboard language cookie, else the browser's language; `?lang=en` for the English original. */
async function language(searchParams: Promise<Record<string, string | string[] | undefined>>) {
  const h = await headers();
  const { lang } = await searchParams;
  return pageLanguage({ query: lang, cookies: h.get("cookie"), acceptLanguage: h.get("accept-language") });
}

export async function generateMetadata({ searchParams }: PageProps<"/privacy">): Promise<Metadata> {
  const t = dashboardText(await language(searchParams));
  return {
    title: `${t.privacyTitle} · SolWatch`,
    description: t.privacyDescription,
    alternates: { canonical: "/privacy" },
  };
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="text-xl font-semibold">{title}</h2>
      <div className="mt-3 space-y-3 leading-relaxed text-muted">{children}</div>
    </section>
  );
}

/** "Title: text" in lists: French puts a space before the colon, Chinese and Japanese use a full-width one. */
const colon = (lang: string) => (lang === "fr" ? " : " : lang === "zh" || lang === "ja" ? "：" : ": ");

const mail = (
  <a href={`mailto:${CONTACT}`} className="text-sol-green hover:underline">
    {CONTACT}
  </a>
);

export default async function Privacy({ searchParams }: PageProps<"/privacy">) {
  const lang = await language(searchParams);
  const t = dashboardText(lang);
  const updated = new Date(UPDATED).toLocaleDateString(lang, { dateStyle: "long", timeZone: "UTC" });
  const stored: [keyof DashboardText, keyof DashboardText][] = [
    ["privacyStoreAccount", "privacyStoreAccountText"],
    ["privacyStorePages", "privacyStorePagesText"],
    ["privacyStoreTelegram", "privacyStoreTelegramText"],
    ["privacyStoreCounters", "privacyStoreCountersText"],
  ];
  return (
    <main lang={lang} className="mx-auto w-full max-w-2xl px-5 py-12">
      <Link href="/" className="text-sm text-muted hover:underline">
        ← SolWatch
      </Link>
      <h1 className="mt-4 text-3xl font-semibold">{t.privacyTitle}</h1>
      <p className="mt-2 text-sm text-muted">{t.privacyUpdated.replace("{date}", updated)}</p>
      {lang !== "en" && (
        <p className="mt-2 text-sm text-muted">
          <SlotText
            text={t.privacyTranslation}
            slots={{
              link: (
                <Link href="/privacy?lang=en" lang="en" className="underline hover:text-foreground">
                  {t.privacyEnglishLink}
                </Link>
              ),
            }}
          />
        </p>
      )}

      <p className="mt-6 leading-relaxed">{t.privacyIntro}</p>

      <Section title={t.privacyStoreTitle}>
        <ul className="list-disc space-y-2 pl-5">
          {stored.map(([title, text]) => (
            <li key={title}>
              <strong className="text-foreground">{t[title]}</strong>
              {colon(lang)}
              {t[text]}
            </li>
          ))}
        </ul>
        <p>{t.privacyStoreNoPasswords}</p>
      </Section>

      <Section title={t.privacyPublicTitle}>
        <p>
          <SlotText
            text={t.privacyPublicText}
            slots={{
              link: (
                <Link href="/alerts" className="text-sol-green hover:underline">
                  {t.privacyPublicLink}
                </Link>
              ),
            }}
          />
        </p>
      </Section>

      <Section title={t.privacyChainTitle}>
        <p>{t.privacyChainText}</p>
        <p>{t.privacyChainLimits}</p>
      </Section>

      <Section title={t.privacyServicesTitle}>
        <ul className="space-y-2">
          {SERVICES.map((s) => (
            <li key={s.name}>
              <strong className="text-foreground">{s.name}</strong>
              {colon(lang)}
              {t[s.role]}
            </li>
          ))}
        </ul>
      </Section>

      <Section title={t.privacyCookiesTitle}>
        <p>{t.privacyCookiesText}</p>
      </Section>

      <Section title={t.privacyRetentionTitle}>
        <p>
          <SlotText text={t.privacyRetentionText} slots={{ email: mail }} />
        </p>
      </Section>

      <Section title={t.privacyRightsTitle}>
        <p>
          <SlotText text={t.privacyRightsText} slots={{ email: mail }} />
        </p>
      </Section>
    </main>
  );
}
