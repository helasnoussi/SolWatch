import Link from "next/link";
import { headers } from "next/headers";
import { Logo } from "@/components/logo";
import { PublicAlertCard } from "@/components/public-alert-card";
import { languageFromCookies } from "@/lib/languages";
import { loadPublicAlerts } from "@/lib/public-alerts-db";
import { seedSampleAlerts } from "@/lib/sample-alerts";
import { getRegistryStats } from "@/lib/solana/agent";
import { explorerAddress } from "@/lib/solana/program";
import { GUEST_OWN_PAGES_MESSAGE, OWN_PAGES_LIMIT_MESSAGE, WATCH_LIMIT_MESSAGE, watchRoom } from "@/lib/limits";
import { createSupabaseServer } from "@/lib/supabase/server";
import { addWatch, signOut, watchDemoBlog } from "./actions";
import { AlertFeed, type AlertRow } from "./alert-feed";
import { LanguageSelect } from "./language-select";
import { SuggestedSources } from "./suggested-sources";
import { TelegramConnect } from "./telegram-connect";
import { VoiceAgent } from "./voice-agent";
import { WatchList, type WatchRow } from "./watch-list";

async function loadStats() {
  try {
    return await getRegistryStats();
  } catch {
    return null;
  }
}

/** Real alerts about official sources shown above the user's own feed: few, so the feed stays in view. */
const OFFICIAL_ALERTS_SHOWN = 3;

export default async function Dashboard() {
  const supabase = await createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  // A language picked on the home page before signing in becomes the
  // account's, unless the account already chose one.
  const { data: profile } = await supabase.from("profiles").select("language").maybeSingle();
  let language = profile?.language ?? "en";
  const picked = languageFromCookies(h.get("cookie") ?? "");
  if (user && !profile && picked) {
    const { error } = await supabase
      .from("profiles")
      .upsert({ user_id: user.id, language: picked, updated_at: new Date().toISOString() });
    if (!error) language = picked;
  }

  // First visit: copy a few proven sample alerts, in that language, so the feed is never empty.
  if (user) await seedSampleAlerts(user, origin, language);

  const [{ data: watches }, { data: alerts }, { data: telegram }, stats, publicAlerts] = await Promise.all([
    supabase.from("watches").select("*").order("created_at"),
    supabase.from("alerts").select("*").order("created_at", { ascending: false }).limit(30),
    supabase.from("telegram_links").select("chat_id").maybeSingle(),
    loadStats(),
    loadPublicAlerts(30, language),
  ]);

  // Real alerts about official sources, in the user's language when one exists:
  // new accounts see what SolWatch caught lately, not only the demo samples.
  const ownChanges = new Set((alerts ?? []).map((a) => a.content_hash as string));
  const officialAlerts = (publicAlerts ?? [])
    .filter((a) => !a.published?.older && !ownChanges.has(a.contentHash))
    .slice(0, OFFICIAL_ALERTS_SHOWN);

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
  const guest = user?.is_anonymous ?? false;
  const { full, ownFull } = watchRoom((watches ?? []).map((w) => w.url), guest);
  // The URL form and the demo blog add pages of one's own.
  const formClosed = full || ownFull;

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
            {formClosed && (
              <p className="text-xs text-amber-300">{full ? WATCH_LIMIT_MESSAGE : guest ? GUEST_OWN_PAGES_MESSAGE : OWN_PAGES_LIMIT_MESSAGE}</p>
            )}
            <input
              name="url"
              type="url"
              required
              disabled={formClosed}
              placeholder="https://protocol.xyz/blog"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-sol-purple disabled:cursor-not-allowed disabled:opacity-50"
            />
            <div className="flex gap-2">
              <input
                name="label"
                placeholder="Label (optional)"
                disabled={formClosed}
                className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-sol-purple disabled:cursor-not-allowed disabled:opacity-50"
              />
              <button
                disabled={formClosed}
                className="rounded-lg bg-sol-purple px-4 text-sm font-medium text-white hover:bg-sol-violet disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-sol-purple"
              >
                Watch
              </button>
            </div>
          </form>
          {!hasDemoWatch && !full && (
            <form action={watchDemoBlog} className="mt-2">
              <button className="text-xs text-sol-green hover:underline">+ Try it with our demo protocol blog</button>
            </form>
          )}
          <SuggestedSources watchedUrls={(watches ?? []).map((w) => w.url)} full={full} />
          <WatchList watches={(watches ?? []) as WatchRow[]} demoUrl={`${origin}/demo`} guest={guest} />
        </section>

        {/* On phones, alerts come first once the user watches a page; desktop keeps two columns. */}
        <section className={(watches ?? []).length > 0 ? "order-first lg:order-none" : undefined}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Alerts</h2>
            <LanguageSelect value={language} />
          </div>
          <div className="mt-3">
            <VoiceAgent language={language} />
          </div>
          <div className="mt-3">
            <TelegramConnect connected={Boolean(telegram?.chat_id)} />
          </div>
          {officialAlerts.length > 0 && (
            <div className="mt-6">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="font-semibold">Latest from official Solana sources</h3>
                <Link href="/alerts" className="shrink-0 text-xs text-sol-green hover:underline">
                  All alerts →
                </Link>
              </div>
              <p className="mt-1 text-xs text-muted">
                What SolWatch caught lately on the pages it watches for everyone, each alert proven on-chain. Follow a
                source above to get its next alerts live, in your language.
              </p>
              <ul className="mt-3 space-y-3">
                {officialAlerts.map((a) => (
                  <PublicAlertCard key={a.proof} alert={a} heading="h4" />
                ))}
              </ul>
            </div>
          )}

          <h3 className="mt-8 font-semibold">Your alerts</h3>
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
