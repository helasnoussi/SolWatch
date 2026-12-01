import Link from "next/link";
import { headers } from "next/headers";
import { Logo } from "@/components/logo";
import { seedSampleAlerts } from "@/lib/sample-alerts";
import { getRegistryStats } from "@/lib/solana/agent";
import { explorerAddress } from "@/lib/solana/program";
import { createSupabaseServer } from "@/lib/supabase/server";
import { addWatch, signOut, watchDemoBlog } from "./actions";
import { AlertFeed, type AlertRow } from "./alert-feed";
import { LanguageSelect } from "./language-select";
import { SuggestedSources } from "./suggested-sources";
import { VoiceAgent } from "./voice-agent";
import { WatchList, type WatchRow } from "./watch-list";

async function loadStats() {
  try {
    return await getRegistryStats();
  } catch {
    return null;
  }
}

export default async function Dashboard() {
  const supabase = await createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  // First visit: copy a few proven sample alerts so the feed is never empty.
  if (user) await seedSampleAlerts(user, origin);

  const [{ data: watches }, { data: alerts }, { data: profile }, stats] = await Promise.all([
    supabase.from("watches").select("*").order("created_at"),
    supabase.from("alerts").select("*").order("created_at", { ascending: false }).limit(30),
    supabase.from("profiles").select("language").maybeSingle(),
    loadStats(),
  ]);

  const paths = (alerts ?? []).map((a) => a.audio_path).filter(Boolean) as string[];
  const signed = paths.length
    ? (await supabase.storage.from("alert-audio").createSignedUrls(paths, 60 * 60)).data ?? []
    : [];
  const audioByPath = new Map(signed.map((s) => [s.path, s.signedUrl]));
  const initialAlerts: AlertRow[] = (alerts ?? []).map((a) => ({
    ...a,
    audio_url: a.audio_path ? (audioByPath.get(a.audio_path) ?? null) : null,
  }));

  const hasDemoWatch = (watches ?? []).some((w) => w.url === `${origin}/demo`);

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-6">
      <header className="flex items-center justify-between">
        <Link href="/">
          <Logo />
        </Link>
        <div className="flex items-center gap-4 text-sm text-muted">
          <span className="hidden sm:inline">{user?.email || "Guest"}</span>
          <form action={signOut}>
            <button className="hover:text-foreground">Sign out</button>
          </form>
        </div>
      </header>

      <section className="mt-8 grid gap-4 sm:grid-cols-3">
        <Stat label="Pages watched" value={(watches ?? []).filter((w) => w.active).length} />
        <Stat label="Alerts proven on-chain (all users)" value={stats?.alertCount ?? "–"} accent />
        <Stat label="Critical alerts on-chain" value={stats?.criticalCount ?? "–"} />
      </section>
      {stats && (
        <p className="mt-2 text-xs text-muted">
          Live from the SolWatch registry{" "}
          <a className="font-mono underline" href={explorerAddress(stats.registry)} target="_blank" rel="noreferrer">
            {stats.registry.slice(0, 8)}…
          </a>{" "}
          on Solana devnet.
        </p>
      )}

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section>
          <h2 className="text-lg font-semibold">Watched pages</h2>
          <form action={addWatch} className="mt-3 space-y-2 rounded-2xl border border-border bg-surface p-4">
            <input
              name="url"
              type="url"
              required
              placeholder="https://protocol.xyz/blog"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-sol-purple"
            />
            <div className="flex gap-2">
              <input
                name="label"
                placeholder="Label (optional)"
                className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-sol-purple"
              />
              <button className="rounded-lg bg-sol-purple px-4 text-sm font-medium text-white hover:bg-sol-violet">
                Watch
              </button>
            </div>
          </form>
          {!hasDemoWatch && (
            <form action={watchDemoBlog.bind(null, origin)} className="mt-2">
              <button className="text-xs text-sol-green hover:underline">
                + Try it with our demo protocol blog
              </button>
            </form>
          )}
          <SuggestedSources
            watchedUrls={(watches ?? []).map((w) => w.url)}
            full={(watches ?? []).length >= 5}
          />
          <WatchList watches={(watches ?? []) as WatchRow[]} demoUrl={`${origin}/demo`} />
        </section>

        {/* On phones, alerts come first once the user watches a page; desktop keeps two columns. */}
        <section className={(watches ?? []).length > 0 ? "order-first lg:order-none" : undefined}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Alerts</h2>
            <LanguageSelect value={profile?.language ?? "en"} />
          </div>
          <div className="mt-3">
            <VoiceAgent language={profile?.language ?? "en"} />
          </div>
          <AlertFeed userId={user!.id} initialAlerts={initialAlerts} />
        </section>
      </div>
    </main>
  );
}

function Stat({ label, value, accent }: { label: string; value: number | string; accent?: boolean }) {
  return (
    <div className="rounded-2xl border border-border bg-surface p-4">
      <div className="text-xs text-muted">{label}</div>
      <div className={`mt-1 text-3xl font-semibold ${accent ? "sol-gradient-text" : ""}`}>{value}</div>
    </div>
  );
}
