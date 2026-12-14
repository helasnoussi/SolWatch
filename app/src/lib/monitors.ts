import "server-only";
import Firecrawl from "@mendable/firecrawl-js";
import { scheduleCron } from "./monitor-schedule";

export type Monitor = Awaited<ReturnType<Firecrawl["getMonitor"]>>;

const WEBHOOK_PATH = "/api/webhooks/firecrawl";
const NAME_PREFIX = "SolWatch · ";

let client: Firecrawl | undefined;
const firecrawl = () => (client ??= new Firecrawl({ apiKey: process.env.FIRECRAWL_API_KEY }));

/**
 * How often Firecrawl re-checks each watched page. Each check costs one scrape
 * credit: 10 URLs every 12 hours is ~600 credits a month, within Firecrawl's
 * free 1,000. The daily cron moves existing monitors to a changed schedule.
 * A cron expression, or "every N hours" turned into one (Firecrawl lists
 * monitors with their cron only).
 */
export const MONITOR_SCHEDULE = scheduleCron(process.env.FIRECRAWL_MONITOR_SCHEDULE);

/** Upper bound on monitors (one per distinct URL), to protect the credit balance. */
export const MAX_LIVE_MONITORS = Number(process.env.FIRECRAWL_MAX_MONITORS || 25);

/**
 * Creates the Firecrawl Monitor of one watched URL (shared by everyone
 * watching it, see shared-monitors.ts). Firecrawl scrapes it on a schedule and
 * posts a signed `monitor.page` webhook back to SolWatch when the page changes.
 */
export async function createWatchMonitor(url: string, appUrl: string) {
  const monitor = await firecrawl().createMonitor({
    name: `${NAME_PREFIX}${url}`.slice(0, 100),
    schedule: { cron: MONITOR_SCHEDULE },
    targets: [
      {
        type: "scrape",
        urls: [url],
        scrapeOptions: { formats: ["markdown"], onlyMainContent: true },
      },
    ],
    webhook: {
      url: `${appUrl}${WEBHOOK_PATH}`,
      events: ["monitor.page"],
    },
    retentionDays: 7,
  });
  return monitor.id;
}

export async function setWatchMonitorActive(monitorId: string, active: boolean) {
  await firecrawl().updateMonitor(monitorId, { status: active ? "active" : "paused" });
}

/** Applies MONITOR_SCHEDULE to a monitor created with another schedule. */
export async function setWatchMonitorSchedule(monitorId: string) {
  await firecrawl().updateMonitor(monitorId, { schedule: { cron: MONITOR_SCHEDULE } });
}

export async function deleteWatchMonitor(monitorId: string) {
  await firecrawl().deleteMonitor(monitorId);
}

/** Starts a check right away; the result arrives through the same webhook. */
export async function runWatchMonitor(monitorId: string) {
  await firecrawl().runMonitor(monitorId);
}

/**
 * Every SolWatch monitor of the Firecrawl team (webhook to SolWatch, from
 * production or a preview, or a SolWatch name), so monitors of other
 * projects are never touched.
 */
export async function listSolWatchMonitors(): Promise<Monitor[]> {
  const all: Monitor[] = [];
  for (let offset = 0; ; offset += 100) {
    const page = await firecrawl().listMonitors({ limit: 100, offset });
    all.push(...page);
    if (page.length < 100) break;
  }
  return all.filter((m) => m.webhook?.url?.endsWith(WEBHOOK_PATH) || m.name.startsWith(NAME_PREFIX));
}
