import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy · SolWatch",
  description: "What SolWatch stores, which services see it, what goes on-chain and how to get your data deleted.",
  alternates: { canonical: "/privacy" },
};

const CONTACT = "solwatchapp@gmail.com";
const UPDATED = "December 17, 2026";

/** Each service that receives data, and exactly what it receives. */
const SERVICES: { name: string; role: string }[] = [
  { name: "Supabase", role: "Database, sign-in and audio files. Hosted in the EU (Ireland)." },
  {
    name: "Vercel",
    role: "Hosts the app (servers in Dublin) and counts page views without cookies. Links are counted without their query string, so sign-in tokens are never sent.",
  },
  { name: "Brevo", role: "Sends the sign-in emails. Clicks on the sign-in link are counted anonymously." },
  { name: "Firecrawl", role: "Fetches the pages you watch. It receives their URLs, never your email." },
  { name: "Anthropic (Claude)", role: "Reads what changed on a watched page and writes the alert summary." },
  {
    name: "ElevenLabs",
    role: "Reads alerts aloud. When you talk to the voice analyst, it also receives your voice and the list of your recent alerts and pages for that conversation.",
  },
  { name: "Telegram", role: "Only if you connect it: delivers your alerts to your Telegram chat." },
  { name: "Solana", role: "Public blockchain where the proof of each alert is recorded (see below)." },
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="text-xl font-semibold">{title}</h2>
      <div className="mt-3 space-y-3 leading-relaxed text-muted">{children}</div>
    </section>
  );
}

export default function Privacy() {
  return (
    <main className="mx-auto w-full max-w-2xl px-5 py-12">
      <Link href="/" className="text-sm text-muted hover:underline">
        ← SolWatch
      </Link>
      <h1 className="mt-4 text-3xl font-semibold">Privacy</h1>
      <p className="mt-2 text-sm text-muted">Last updated {UPDATED}</p>

      <p className="mt-6 leading-relaxed">
        SolWatch is responsible for the data described here. It keeps only what it needs to watch pages for you and
        send you alerts. No ads, no ad trackers, and your data is never sold.
      </p>

      <Section title="What we store">
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong className="text-foreground">Your account</strong>: your email address if you sign in by email. Guest
            accounts are anonymous and have no email.
          </li>
          <li>
            <strong className="text-foreground">Your pages and alerts</strong>: the pages you watch, the alerts written
            about them, their audio files and your alert language.
          </li>
          <li>
            <strong className="text-foreground">Telegram</strong>: your Telegram chat number, only if you connect it.
          </li>
          <li>
            <strong className="text-foreground">Daily counters</strong>: how many manual checks and voice sessions you
            used today, to keep costs under control.
          </li>
        </ul>
        <p>We do not store passwords (sign-in is by email link) and we never ask for a wallet.</p>
      </Section>

      <Section title="What is public">
        <p>
          Alerts about the official sources SolWatch suggests are public: on the{" "}
          <Link href="/alerts" className="text-sol-green hover:underline">
            latest alerts
          </Link>{" "}
          page, on the @SolWatchAlerts Telegram channel and in the paid feed for other agents. Alerts about pages you
          added yourself are never published.
        </p>
      </Section>

      <Section title="What goes on-chain">
        <p>
          Every alert is proven on Solana with SHA-256 fingerprints of the page address, the page content and the alert
          text, plus its severity, category and time. No name, email or account identifier is ever written on-chain.
        </p>
        <p>
          A fingerprint cannot be turned back into the text, but anyone who already knows a page address can check
          whether SolWatch recorded an alert about it. Records on a blockchain cannot be deleted.
        </p>
      </Section>

      <Section title="Services that receive data">
        <ul className="space-y-2">
          {SERVICES.map((s) => (
            <li key={s.name}>
              <strong className="text-foreground">{s.name}</strong>: {s.role}
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Cookies">
        <p>
          One cookie keeps you signed in. If you pick an alert language on the home page, a second one remembers it
          for a year, so your account starts in that language. There are no advertising or analytics cookies, so
          there is nothing to accept.
        </p>
      </Section>

      <Section title="How long we keep it, and deletion">
        <p>
          Your data stays as long as your account exists. Removing a page from your dashboard also deletes its alerts.
          To delete your whole account, write to{" "}
          <a href={`mailto:${CONTACT}`} className="text-sol-green hover:underline">
            {CONTACT}
          </a>{" "}
          from the address you sign in with: it is done within 30 days. On-chain fingerprints stay, as explained above.
        </p>
      </Section>

      <Section title="Your rights">
        <p>
          You can ask to see, correct, export or delete your data, or object to how it is used, by writing to{" "}
          <a href={`mailto:${CONTACT}`} className="text-sol-green hover:underline">
            {CONTACT}
          </a>
          . If you are not satisfied with the answer, you can complain to your data protection authority (in France,
          the CNIL).
        </p>
      </Section>
    </main>
  );
}
