import Link from "next/link";
import { Logo } from "@/components/logo";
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
        <Link href="/login" className="rounded-full border border-border px-4 py-1.5 text-sm hover:border-sol-purple">
          Sign in
        </Link>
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

      <footer className="mt-auto pt-16 text-center text-xs text-muted">
        Program <span className="font-mono">{SOLWATCH_PROGRAM_ADDRESS}</span> · Solana devnet
      </footer>
    </main>
  );
}
