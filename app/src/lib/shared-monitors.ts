import "server-only";
import {
  createWatchMonitor,
  deleteWatchMonitor,
  MAX_LIVE_MONITORS,
  setWatchMonitorActive,
} from "./monitors";
import { createSupabaseAdmin } from "./supabase/admin";
import { groupByUrl } from "./watch-groups";

// One Firecrawl Monitor per URL, shared by every watch of that URL: a page is
// scraped once per schedule however many users watch it. The monitor id is
// stored on each of those watches (watches.firecrawl_monitor_id).

/**
 * Best effort: gives a new watch the monitor of its URL, creating it if no
 * other watch has one yet. The watch still works without it ("Check now" and
 * the daily cron).
 */
export async function attachMonitor(watch: { id: string; url: string }, appUrl: string) {
  try {
    const admin = createSupabaseAdmin();
    const { data: rows } = await admin
      .from("watches")
      .select("url, firecrawl_monitor_id")
      .not("firecrawl_monitor_id", "is", null);
    let monitorId = rows?.find((r) => r.url === watch.url)?.firecrawl_monitor_id as string | undefined;
    if (monitorId) {
      await setWatchMonitorActive(monitorId, true);
    } else {
      if (new Set(rows?.map((r) => r.firecrawl_monitor_id)).size >= MAX_LIVE_MONITORS) return;
      monitorId = await createWatchMonitor(watch.url, appUrl);
    }
    await admin.from("watches").update({ firecrawl_monitor_id: monitorId }).eq("id", watch.id);
  } catch (e) {
    console.error("Firecrawl monitor not attached:", e);
  }
}

/**
 * After a watch was turned on/off or deleted: the shared monitor runs while
 * at least one of its watches is active, and is deleted with its last watch.
 */
export async function syncMonitor(monitorId: string) {
  try {
    const { data: rows } = await createSupabaseAdmin()
      .from("watches")
      .select("active")
      .eq("firecrawl_monitor_id", monitorId);
    if (!rows?.length) await deleteWatchMonitor(monitorId);
    else await setWatchMonitorActive(monitorId, rows.some((r) => r.active));
  } catch (e) {
    console.error("Firecrawl monitor not updated:", e);
  }
}

export type MonitorWatch = { id: string; url: string; active: boolean; firecrawl_monitor_id: string | null };

export type MonitorPlan = {
  /** Point these watches at the URL's kept monitor. */
  assign: { monitorId: string; watchIds: string[] }[];
  /** Duplicate monitors of a URL, no longer referenced once `assign` is applied. */
  remove: string[];
  /** Kept monitors whose URL gained or lost watches in the merge. */
  status: { monitorId: string; active: boolean }[];
};

/**
 * Pure: how to go from any number of monitors per URL (one per watch, before
 * 2026-12-10) to one. Keeps a monitor of an active watch when there is one.
 */
export function planMonitorDedup(watches: MonitorWatch[]): MonitorPlan {
  const plan: MonitorPlan = { assign: [], remove: [], status: [] };
  for (const group of groupByUrl(watches)) {
    const ids = [...new Set(group.flatMap((w) => (w.firecrawl_monitor_id ? [w.firecrawl_monitor_id] : [])))];
    if (ids.length === 0) continue;
    const keep = group.find((w) => w.active && w.firecrawl_monitor_id)?.firecrawl_monitor_id ?? ids[0];
    const watchIds = group.filter((w) => w.firecrawl_monitor_id !== keep).map((w) => w.id);
    if (watchIds.length) plan.assign.push({ monitorId: keep, watchIds });
    plan.remove.push(...ids.filter((id) => id !== keep));
    if (ids.length > 1) plan.status.push({ monitorId: keep, active: group.some((w) => w.active) });
  }
  return plan;
}

/** Idempotent: merges duplicate monitors so each URL has at most one. Run by the daily cron. */
export async function dedupeMonitors() {
  const admin = createSupabaseAdmin();
  const { data, error } = await admin.from("watches").select("id, url, active, firecrawl_monitor_id");
  if (error) throw new Error(`loading watches: ${error.message}`);
  const plan = planMonitorDedup((data ?? []) as MonitorWatch[]);

  for (const { monitorId, watchIds } of plan.assign) {
    const { error: e } = await admin.from("watches").update({ firecrawl_monitor_id: monitorId }).in("id", watchIds);
    if (e) throw new Error(`assigning monitor: ${e.message}`);
  }
  // Only once no watch points at them any more.
  const failures: string[] = [];
  for (const id of plan.remove) {
    await deleteWatchMonitor(id).catch((e: unknown) => failures.push(`${id}: ${String(e)}`));
  }
  for (const { monitorId, active } of plan.status) {
    await setWatchMonitorActive(monitorId, active).catch((e: unknown) => failures.push(`${monitorId}: ${String(e)}`));
  }
  if (failures.length) console.error("Monitor dedup failures:", failures);
  return { merged: plan.assign.reduce((n, a) => n + a.watchIds.length, 0), deleted: plan.remove.length, failures };
}
