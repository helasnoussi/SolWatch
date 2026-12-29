import "server-only";
import { after } from "next/server";
import { translateChange } from "./alert-translations";
import { analyzeChange, type Verdict } from "./analyze";
import { scrapePage } from "./firecrawl";
import { sha256, toHex } from "./hash";
import { isOlderPost, publicationDate } from "./published";
import { logAlertOnchain } from "./solana/agent";
import { LANGUAGES, isLanguageCode, type LanguageCode } from "./languages";
import { isOfficialSource } from "./public-alerts";
import { OFFICIAL_SOURCES } from "./suggested-sources";
import { createSupabaseAdmin } from "./supabase/admin";
import { recentAlertsFor, type RecentAlert } from "./recent-alerts";
import { postToChannel } from "./telegram-channel";
import { notifyWatchers } from "./telegram-personal";
import { isApiSource, readApiSource } from "./api-sources";

export type Watch = {
  id: string;
  user_id: string;
  url: string;
  label: string;
  last_content_hash: string | null;
  last_checked_at?: string | null;
  last_status?: string | null;
};

export type CheckResult =
  | { status: "baseline" | "unchanged" | "insignificant" }
  | { status: "alert"; alertId: string; errors: string[] }
  | { status: "paused" }
  | { status: "error"; error: string };

/** Runs after the response when called during a request, else right away (scripts, tests). */
function inBackground(what: string, task: () => Promise<unknown>) {
  const run = () => task().catch((e: unknown) => console.error(`Failed ${what}:`, e));
  try {
    after(run);
  } catch {
    void run();
  }
}

const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Shown when scraping or the AI call fails, e.g. once the provider credits run out. */
export const PAUSED_STATUS = "live analysis paused";
/** Watch status when the change only brought back an item published long ago. */
export const OLDER_POST_STATUS = "older post";
/** Watch status when the change is about an item SolWatch already reported. */
export const ALREADY_REPORTED_STATUS = "already reported";

/**
 * Pure: why a verdict gives no alert, or null when it does. An item already
 * reported, or published long ago and shown again (page reordered, a
 * redesign, checks paused), is not news: no alert, no proof, no post.
 */
export function skipStatus(verdict: Verdict, now = new Date().toISOString()): string | null {
  if (verdict.already_reported) return ALREADY_REPORTED_STATUS;
  if (!verdict.is_significant) return "insignificant";
  if (isOlderPost(publicationDate(verdict.published_on), now)) return OLDER_POST_STATUS;
  return null;
}

/**
 * Verdicts that leave the snapshot empty only after a Firecrawl Monitor alert
 * (a manual or scheduled check stores the page with them).
 */
const MONITOR_VERDICTS = new Set(["alert", "insignificant", OLDER_POST_STATUS, ALREADY_REPORTED_STATUS]);

/** A provider call (Firecrawl, Claude) failed: the check is paused, not broken. */
class ProviderUnavailable extends Error {}

async function provider<T>(name: string, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (e) {
    console.error(`${name} unavailable:`, e);
    throw new ProviderUnavailable(`${name}: ${errorMessage(e)}`);
  }
}

/**
 * Name of the page given to Claude. Not a user's own label: the verdict is
 * shared by everyone watching the URL, and labels are private.
 */
export function publicLabel(url: string) {
  return OFFICIAL_SOURCES.find((s) => s.url === url)?.label ?? new URL(url).hostname;
}

/** Oldest last check among watchers: updates after it are new to someone. */
function lastCheck(watches: Watch[]): string | null {
  const times = watches.map((w) => w.last_checked_at ?? null);
  return times.includes(null) ? null : (times as string[]).sort()[0];
}

/** Firecrawl change-tracking tag: one per URL, shared by everyone watching it. */
export const urlTag = (url: string) => `url-${toHex(sha256(url)).slice(0, 32)}`;

/**
 * One agent cycle for one page and everyone watching it:
 * Firecrawl scrape (once) → Claude verdict (once per language) →
 * Solana proof (once per language) → one Supabase alert row per watcher.
 * The on-chain proof is best effort: the alert is saved even if it fails.
 * The voice is generated later, on first listen (see alert-voice.ts).
 *
 * All `watches` must share one URL. Callers pass every active watch of that
 * URL, so their snapshots move together with the shared Firecrawl tag.
 */
export async function checkUrl(
  watches: Watch[],
  /** Diff already computed by a Firecrawl Monitor (webhook): skips our own scrape. */
  monitorDiff?: string,
): Promise<Map<string, CheckResult>> {
  const results = new Map<string, CheckResult>();
  if (watches.length === 0) return results;
  const { url } = watches[0];
  if (watches.some((w) => w.url !== url)) throw new Error("checkUrl: watches must share one URL");

  const db = createSupabaseAdmin();
  /** `contentHash`: string = new snapshot, null = forget it, undefined = keep. */
  const mark = async (group: Watch[], result: CheckResult, status: string, contentHash?: string | null) => {
    for (const w of group) results.set(w.id, result);
    await db
      .from("watches")
      .update({
        last_checked_at: new Date().toISOString(),
        last_status: status,
        ...(contentHash !== undefined ? { last_content_hash: contentHash } : {}),
      })
      .in(
        "id",
        group.map((w) => w.id),
      );
  };
  const fail = (group: Watch[], e: unknown) =>
    e instanceof ProviderUnavailable
      ? mark(group, { status: "paused" }, PAUSED_STATUS)
      : mark(group, { status: "error", error: errorMessage(e) }, `error: ${errorMessage(e)}`.slice(0, 300));

  let page: {
    markdown: string;
    diff: string | undefined;
    changeStatus: string | undefined;
    /** API sources: saves the state read, once the change was handled. */
    commit?: () => Promise<void>;
  };
  try {
    page = monitorDiff
      ? { markdown: "", diff: monitorDiff, changeStatus: "changed" }
      : isApiSource(url)
        ? { ...(await provider("source API", () => readApiSource(url, lastCheck(watches)))), changeStatus: undefined }
        : await provider("firecrawl", () => scrapePage(url, urlTag(url)));
  } catch (e) {
    await fail(watches, e);
    return results;
  }

  // What the agent analysed: the full page, or the monitor's diff.
  const analysed = monitorDiff ?? page.markdown;
  const contentHash = toHex(sha256(analysed));
  // After a monitor alert we have no full-page snapshot, so the next manual
  // check starts a fresh baseline instead of re-alerting on the same change.
  const nextSnapshot = monitorDiff ? null : contentHash;

  let changed = watches;
  if (!monitorDiff) {
    const baseline = watches.filter((w) => !w.last_content_hash);
    // Firecrawl saw no change since the last scrape of this URL: anyone still
    // on an older snapshot (e.g. a watch turned back on) just catches up.
    const unchanged = watches.filter(
      (w) => w.last_content_hash && (w.last_content_hash === contentHash || page.changeStatus === "same"),
    );
    changed = watches.filter((w) => !baseline.includes(w) && !unchanged.includes(w));
    // A snapshot emptied after a monitor alert: store the page, but keep the
    // verdict on that change and its time, or this check would erase what the
    // agent decided (was a change missed, or rightly skipped?).
    const afterVerdict = baseline.filter((w) => w.last_status && MONITOR_VERDICTS.has(w.last_status));
    const fresh = baseline.filter((w) => !afterVerdict.includes(w));
    if (fresh.length) await mark(fresh, { status: "baseline" }, "baseline", contentHash);
    if (afterVerdict.length) {
      for (const w of afterVerdict) results.set(w.id, { status: "baseline" });
      await db
        .from("watches")
        .update({ last_content_hash: contentHash })
        .in(
          "id",
          afterVerdict.map((w) => w.id),
        );
    }
    if (unchanged.length) await mark(unchanged, { status: "unchanged" }, "unchanged", contentHash);
  }
  if (changed.length === 0) {
    await page.commit?.();
    return results;
  }

  // Same page, same change: one verdict and one proof per language.
  const { data: profiles } = await db
    .from("profiles")
    .select("user_id, language")
    .in(
      "user_id",
      changed.map((w) => w.user_id),
    );
  const languageOf = (w: Watch): LanguageCode => {
    const code = profiles?.find((p) => p.user_id === w.user_id)?.language ?? "en";
    return isLanguageCode(code) ? code : "en";
  };
  const byLanguage = new Map<LanguageCode, Watch[]>();
  for (const w of changed) {
    const code = languageOf(w);
    byLanguage.set(code, [...(byLanguage.get(code) ?? []), w]);
  }

  // One decision per change. The lead language (English when someone reads
  // it) decides whether to alert, how severe and which date; the other
  // languages only write their own title and summary. Separate verdicts could
  // disagree: on Dec 29 the same diff alerted French readers but not English ones.
  const languages = [...byLanguage.keys()].sort((a, b) => Number(b === "en") - Number(a === "en"));
  const lead = languages[0];
  const analyse = (language: LanguageCode, recentAlerts?: RecentAlert[]) =>
    provider("claude", () =>
      analyzeChange({
        url,
        label: publicLabel(url),
        diff: page.diff,
        markdown: page.markdown,
        language: LANGUAGES[language],
        recentAlerts,
      }),
    );
  let decision: Verdict;
  try {
    decision = await analyse(lead, await recentAlertsFor(url));
  } catch (e) {
    await fail(changed, e);
    return results;
  }
  const skipped = skipStatus(decision);
  if (skipped) {
    await mark(changed, { status: "insignificant" }, skipped, nextSnapshot);
    await page.commit?.();
    return results;
  }

  let failed = false;
  const written = new Map<LanguageCode, { title: string; summary: string }>();
  for (const language of languages) {
    const group = byLanguage.get(language)!;
    try {
      let verdict = decision;
      if (language !== lead) {
        const { title, summary } = await analyse(language);
        verdict = { ...decision, title, summary };
      }
      const { alert, proof, publishedOn, detectedAt } = await saveAlerts(group, verdict, {
        url,
        analysed,
        contentHash,
        diff: page.diff,
      });
      for (const w of group) results.set(w.id, alert(w));
      written.set(language, { title: verdict.title, summary: verdict.summary });
      await postToChannel({
        url,
        language,
        title: verdict.title,
        summary: verdict.summary,
        severity: verdict.severity,
        category: verdict.category,
        publishedOn,
        detectedAt,
        proof: proof ? `/proof/${proof}` : null,
      });
      await notifyWatchers(
        group,
        {
          url,
          title: verdict.title,
          summary: verdict.summary,
          severity: verdict.severity,
          category: verdict.category,
          proof: proof ? `/proof/${proof}` : null,
        },
        language,
      );
      await db
        .from("watches")
        .update({ last_checked_at: new Date().toISOString(), last_status: "alert", last_content_hash: nextSnapshot })
        .in(
          "id",
          group.map((w) => w.id),
        );
    } catch (e) {
      failed = true;
      await fail(group, e);
    }
  }
  // A failed verdict is retried next time against the same reference.
  if (!failed) await page.commit?.();
  // Official sources are mostly watched in English: other languages get a
  // translation for the dashboards, after the response (the daily cron
  // catches up whatever fails).
  const english = written.get("en");
  if (english && isOfficialSource(url)) {
    inBackground("translating the alert", () => translateChange({ contentHash, ...english }, written.keys()));
  }
  return results;
}

/** Result for one watch (e.g. "Check now"). Prefer checkUrl with every watcher of the URL. */
export async function checkWatch(watch: Watch, monitorDiff?: string): Promise<CheckResult> {
  return (await checkUrl([watch], monitorDiff)).get(watch.id)!;
}

/** Proves the verdict on-chain once, then saves one alert per watcher. */
async function saveAlerts(
  group: Watch[],
  verdict: Verdict,
  change: { url: string; analysed: string; contentHash: string; diff: string | undefined },
): Promise<{
  alert: (w: Watch) => CheckResult;
  /** Transaction signature of the on-chain proof, if it was written. */
  proof: string | null;
  publishedOn: string | null;
  detectedAt: string;
}> {
  const urlHash = sha256(change.url);
  const summaryHash = sha256(verdict.summary);

  const errors: string[] = [];
  const proof = await logAlertOnchain({
    urlHash,
    contentHash: sha256(change.analysed),
    summaryHash,
    severity: verdict.severity,
    category: verdict.category,
  }).catch((e: unknown) => {
    errors.push(`solana: ${errorMessage(e)}`);
    return null;
  });

  const publishedOn = publicationDate(verdict.published_on);
  const detectedAt = new Date().toISOString();
  const rows = group.map((w) => ({
    id: crypto.randomUUID(),
    user_id: w.user_id,
    watch_id: w.id,
    title: verdict.title,
    summary: verdict.summary,
    severity: verdict.severity,
    category: verdict.category,
    published_on: publishedOn,
    diff: change.diff?.slice(0, 10_000) ?? null,
    url_hash: toHex(urlHash),
    content_hash: change.contentHash,
    summary_hash: toHex(summaryHash),
    audio_path: null,
    tx_signature: proof?.signature ?? null,
    errors,
  }));
  const { error } = await createSupabaseAdmin().from("alerts").insert(rows);
  if (error) throw new Error(`saving alert: ${error.message}`);
  const alertIds = new Map(rows.map((r) => [r.watch_id, r.id]));
  return {
    alert: (w) => ({ status: "alert", alertId: alertIds.get(w.id)!, errors }),
    proof: proof?.signature ?? null,
    publishedOn,
    detectedAt,
  };
}
