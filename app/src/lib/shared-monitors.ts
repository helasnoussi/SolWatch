import "server-only";
import {
  createWatchMonitor,
  deleteWatchMonitor,
  listSolWatchMonitors,
  MAX_LIVE_MONITORS,
  MONITOR_SCHEDULE,
  setWatchMonitorActive,
  setWatchMonitorSchedule,
  type Monitor,
} from "./monitors";
import { isApiSource } from "./api-sources";
import { runPaced } from "./paced";
import { isPreviewDeployment } from "./site";
import { createSupabaseAdmin } from "./supabase/admin";
import { groupByUrl } from "./watch-groups";

/**
 * Pages a Firecrawl Monitor may watch. Not API sources (read for free by
 * /api/status-check) nor our own Vercel previews: a guest opening a preview
 * dashboard gets that preview's demo page, which sits behind Vercel
 * authentication, so its monitor would spend credits on a login redirect.
 */
export const needsMonitor = (url: string) => !isApiSource(url) && !isPreviewDeployment(url);

// One Firecrawl Monitor per URL, shared by every watch of that URL: a page is
// scraped once per schedule however many users watch it. The monitor id is
// stored on each of those watches (watches.firecrawl_monitor_id).

/**
 * Firecrawl allows 3 monitor requests a minute on our plan (the list counts);
 * 21 s apart still hit the limit on Dec 14, so stay at 2 a minute.
 */
const MONITOR_CALL_GAP_MS = 30_000;
/** Time the daily cron gives monitor changes, so the page checks still fit in its 300 s. */
const RECONCILE_BUDGET_MS = 130_000;

/**
 * Best effort: gives a new watch the monitor of its URL, creating it if no
 * other watch has one yet. The watch still works without it ("Check now" and
 * the daily cron).
 */
export async function attachMonitor(watch: { id: string; url: string }, appUrl: string) {
  if (!needsMonitor(watch.url)) return;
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
    else
      await setWatchMonitorActive(
        monitorId,
        rows.some((r) => r.active),
      );
  } catch (e) {
    console.error("Firecrawl monitor not updated:", e);
  }
}

export type MonitorWatch = {
  id: string;
  url: string;
  active: boolean;
  firecrawl_monitor_id: string | null;
};

/** Pure: points every watch of a URL at one monitor, preferably an active watch's. */
export function planMonitorAssignments(watches: MonitorWatch[]) {
  const assign: { monitorId: string; watchIds: string[] }[] = [];
  for (const group of groupByUrl(watches)) {
    const ids = [...new Set(group.flatMap((w) => (w.firecrawl_monitor_id ? [w.firecrawl_monitor_id] : [])))];
    if (ids.length === 0 || !needsMonitor(group[0].url)) continue;
    const keep = group.find((w) => w.active && w.firecrawl_monitor_id)?.firecrawl_monitor_id ?? ids[0];
    const watchIds = group.filter((w) => w.firecrawl_monitor_id !== keep).map((w) => w.id);
    if (watchIds.length) assign.push({ monitorId: keep, watchIds });
  }
  return assign;
}

/**
 * Pure: URLs someone actively watches that have no monitor yet (added before
 * monitors existed, or the creation failed), within the monitor cap. Pages
 * that need no monitor (see needsMonitor) never get one.
 */
export function planMissingMonitors(watches: MonitorWatch[], liveMonitors: number, max: number): string[] {
  const missing = groupByUrl(watches)
    .filter((group) => group.some((w) => w.active) && group.every((w) => !w.firecrawl_monitor_id))
    .map((group) => group[0].url)
    .filter(needsMonitor);
  return missing.slice(0, Math.max(0, max - liveMonitors));
}

export type ListedMonitor = Pick<Monitor, "id" | "status" | "createdAt"> & {
  schedule?: Pick<Monitor["schedule"], "cron">;
};

/** Monitors this young are left alone: their watch row may not point at them yet. */
const GRACE_MS = 10 * 60_000;

/**
 * Pure: Firecrawl calls that make the live monitors match the watches.
 * `monitors` are SolWatch's monitors as listed by Firecrawl; `watches` are
 * every watch after the assignments above. A monitor no watch points at (or
 * only watches of pages that need none, see needsMonitor) is deleted; a referenced
 * one runs iff one of its watches is active, and is moved to `schedule` (when
 * given) if it was created with another one.
 */
export function planMonitorCleanup(monitors: ListedMonitor[], watches: MonitorWatch[], now: number, schedule?: string) {
  const remove: string[] = [];
  const status: { monitorId: string; active: boolean }[] = [];
  const reschedule: string[] = [];
  for (const m of monitors) {
    if (m.status === "deleted") continue;
    // A source now read through an API, or a preview page, needs no monitor.
    const users = watches.filter((w) => w.firecrawl_monitor_id === m.id && needsMonitor(w.url));
    if (users.length === 0) {
      if (now - Date.parse(m.createdAt) > GRACE_MS) remove.push(m.id);
      continue;
    }
    const active = users.some((w) => w.active);
    if (active !== (m.status === "active")) status.push({ monitorId: m.id, active });
    if (schedule && m.schedule?.cron !== schedule) reschedule.push(m.id);
  }
  return { remove, status, reschedule };
}

/** Base URL Firecrawl calls back (webhook), outside a request. */
function productionUrl(): string | undefined {
  if (process.env.APP_URL) return process.env.APP_URL;
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return host ? `https://${host}` : undefined;
}

/**
 * Idempotent, run by the daily cron: one monitor per URL, no orphan monitor
 * spending credits, each monitor active iff someone actively watches its URL,
 * every monitor on the current FIRECRAWL_MONITOR_SCHEDULE, and a monitor for
 * every actively watched page that has none.
 * What fails (credits, rate limit) is simply retried on the next run.
 */
export async function reconcileMonitors(appUrl = productionUrl()) {
  // List first: a monitor created after this point is not touched.
  const monitors = await listSolWatchMonitors();
  const listedAt = Date.now();

  const admin = createSupabaseAdmin();
  const { data, error } = await admin.from("watches").select("id, url, active, firecrawl_monitor_id");
  if (error) throw new Error(`loading watches: ${error.message}`);
  const watches = (data ?? []) as MonitorWatch[];

  const assign = planMonitorAssignments(watches);
  for (const { monitorId, watchIds } of assign) {
    const { error: e } = await admin.from("watches").update({ firecrawl_monitor_id: monitorId }).in("id", watchIds);
    if (e) throw new Error(`assigning monitor: ${e.message}`);
    for (const w of watches) if (watchIds.includes(w.id)) w.firecrawl_monitor_id = monitorId;
  }

  const plan = planMonitorCleanup(monitors, watches, Date.now(), MONITOR_SCHEDULE);
  const failures: string[] = [];
  let deleted = 0;
  let rescheduled = 0;
  let created = 0;
  const liveMonitors = monitors.filter((m) => m.status !== "deleted").length - plan.remove.length;
  const missing = appUrl ? planMissingMonitors(watches, liveMonitors, MAX_LIVE_MONITORS) : [];
  // Deletions first (they stop credit spending), then pauses, then schedules,
  // then monitors for pages that never got one.
  const tasks = [
    ...plan.remove.map(
      (id) => () =>
        deleteWatchMonitor(id).then(
          async () => {
            deleted++;
            // Watches of a page that needs no monitor still point at it.
            await admin.from("watches").update({ firecrawl_monitor_id: null }).eq("firecrawl_monitor_id", id);
          },
          (e: unknown) => failures.push(`delete ${id}: ${String(e)}`.slice(0, 200)),
        ),
    ),
    ...plan.status.map(
      ({ monitorId, active }) =>
        () =>
          setWatchMonitorActive(monitorId, active).catch((e: unknown) =>
            failures.push(`${active ? "resume" : "pause"} ${monitorId}: ${String(e)}`.slice(0, 200)),
          ),
    ),
    ...plan.reschedule.map(
      (id) => () =>
        setWatchMonitorSchedule(id).then(
          () => rescheduled++,
          (e: unknown) => failures.push(`reschedule ${id}: ${String(e)}`.slice(0, 200)),
        ),
    ),
    ...missing.map(
      (url) => () =>
        createWatchMonitor(url, appUrl!)
          .then(async (monitorId) => {
            const { error: e } = await admin.from("watches").update({ firecrawl_monitor_id: monitorId }).eq("url", url);
            if (e) throw new Error(e.message);
            created++;
          })
          .catch((e: unknown) => failures.push(`create ${url}: ${String(e)}`.slice(0, 200))),
    ),
  ];
  const started = await runPaced(tasks, {
    gapMs: MONITOR_CALL_GAP_MS,
    budgetMs: RECONCILE_BUDGET_MS,
    startedAt: listedAt,
  });
  if (failures.length) console.error("Monitor reconcile failures:", failures);
  return {
    monitors: monitors.filter((m) => m.status !== "deleted").length - deleted,
    reassigned: assign.reduce((n, a) => n + a.watchIds.length, 0),
    deleted,
    statusChanges: plan.status.length,
    rescheduled,
    created,
    /** Cron expressions Firecrawl reported at the start of the run, to check schedules converge. */
    schedules: [...new Set(monitors.filter((m) => m.status !== "deleted").map((m) => m.schedule?.cron ?? null))],
    /** Changes left for the next run (time budget reached). */
    postponed: tasks.length - started,
    failures,
  };
}
