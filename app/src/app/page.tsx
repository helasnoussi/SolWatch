import Link from "next/link";
import { LanguagePicker } from "@/components/language-picker";
import { Logo } from "@/components/logo";
import { TELEGRAM_CHANNEL_URL } from "@/lib/site";
import { SOLWATCH_PROGRAM_ADDRESS, explorerAddress } from "@/lib/solana/program";

const steps = [
  {
    title: "Watch",
    text: "Add the official pages of the protocols you follow: blogs, announcements, governance forums.",
    by: "Firecrawl change tracking",
  },
  {
    title: "Judge",
    text: "An AI analyst reads every change, drops the noise and writes a short alert with a severity.",
    by: "Claude",
  },
  {
    title: "Hear",
    text: "Each alert is spoken aloud and lands in your live dashboard the moment it is detected.",
    by: "ElevenLabs + Supabase Realtime",
  },
  {
    title: "Verify",
    text: "Hashes of the page, the summary and a timestamp are written to a Solana program. Anyone can check them.",
    by: "Anchor program on devnet",
  },
];

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-5 py-8">
      <header className="flex items-center justify-between">
        <Logo />
        <nav className="flex items-center gap-4 text-sm">
          <Link href="/alerts" className="text-muted hover:text-foreground">
            Latest alerts
          </Link>
          <Link href="/login" className="rounded-full border border-border px-4 py-1.5 hover:border-sol-purple">
            Sign in
          </Link>
        </nav>
      </header>

      <section className="py-20 text-center sm:py-28">
        <h1 className="mx-auto max-w-3xl text-4xl font-semibold tracking-tight sm:text-6xl">
          Never miss what <span className="sol-gradient-text">Solana protocols</span> announce.
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg text-muted">
          SolWatch is an AI agent that watches protocol announcements for you, tells you out loud what
          changed, and proves every alert on-chain.
        </p>
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <Link href="/login" className="rounded-full bg-sol-purple px-6 py-3 font-medium text-white hover:bg-sol-violet">
            Start watching
          </Link>
          <a
            href={explorerAddress(SOLWATCH_PROGRAM_ADDRESS)}
            target="_blank"
            rel="noreferrer"
            className="rounded-full border border-border px-6 py-3 font-medium hover:border-sol-green"
          >
            View the program on devnet
          </a>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((s, i) => (
          <div key={s.title} className="rounded-2xl border border-border bg-surface p-5">
            <div className="font-mono text-xs text-sol-green">0{i + 1}</div>
            <h2 className="mt-2 text-lg font-semibold">{s.title}</h2>
            <p className="mt-2 text-sm text-muted">{s.text}</p>
            <p className="mt-4 text-xs text-sol-purple">{s.by}</p>
          </div>
        ))}
      </section>

      <section className="mt-4 rounded-2xl border border-border bg-surface p-5">
        <div className="font-mono text-xs text-sol-green">In your language</div>
        <h2 className="mt-2 text-lg font-semibold">Alerts written and spoken in 12 languages</h2>
        <p className="mt-2 mb-4 max-w-2xl text-sm text-muted">
          Protocols announce in technical English. SolWatch summarises every change and reads it aloud in the language
          you pick, on your dashboard and in your private Telegram messages.
        </p>
        <LanguagePicker />
      </section>

      <section className="mt-4 rounded-2xl border border-border bg-surface p-5 sm:flex sm:items-center sm:justify-between sm:gap-6">
        <div>
          <div className="font-mono text-xs text-sol-green">On Telegram</div>
          <h2 className="mt-2 text-lg font-semibold">Get the alerts where you already read</h2>
          <p className="mt-2 max-w-xl text-sm text-muted">
            Follow the public channel for alerts about official Solana sources: validator releases, network status,
            governance forums and news. Or connect the bot from your dashboard to get the alerts of your own pages, in
            your language, as private messages.
          </p>
        </div>
        <div className="mt-4 flex shrink-0 flex-wrap gap-2 sm:mt-0 sm:flex-col">
          <a
            href={TELEGRAM_CHANNEL_URL}
            target="_blank"
            rel="noreferrer"
            className="rounded-full bg-sol-purple px-4 py-2 text-center text-sm font-medium text-white hover:bg-sol-violet"
          >
            Join @SolWatchAlerts
          </a>
          <Link
            href="/login"
            className="rounded-full border border-border px-4 py-2 text-center text-sm font-medium hover:border-sol-green"
          >
            Personal alerts
          </Link>
        </div>
      </section>

      <section className="mt-4 rounded-2xl border border-border bg-surface p-5 sm:flex sm:items-center sm:justify-between sm:gap-6">
        <div>
          <div className="font-mono text-xs text-sol-green">For AI agents · x402</div>
          <h2 className="mt-2 text-lg font-semibold">Pay per call, in USDC on Solana</h2>
          <p className="mt-2 max-w-xl text-sm text-muted">
            Other agents can buy the verified alert feed with no account and no API key: 0.001 USDC per
            request, paid on Solana with the x402 protocol. Every alert comes with its on-chain proof.
          </p>
        </div>
        <code className="mt-4 block overflow-x-auto whitespace-nowrap rounded-lg border border-border px-3 py-2 font-mono text-xs text-muted sm:mt-0">
          GET /api/x402/alerts → 402 Payment Required
        </code>
      </section>

      <footer className="mt-auto pt-16 text-center text-xs text-muted">
        Program <span className="font-mono">{SOLWATCH_PROGRAM_ADDRESS}</span> · Solana devnet ·{" "}
        <Link href="/privacy" className="hover:underline">
          Privacy
        </Link>
      </footer>
    </main>
  );
}
