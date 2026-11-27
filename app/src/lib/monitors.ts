import "server-only";
import Firecrawl from "@mendable/firecrawl-js";

let client: Firecrawl | undefined;
const firecrawl = () => (client ??= new Firecrawl({ apiKey: process.env.FIRECRAWL_API_KEY }));

/** How often Firecrawl re-checks each watched page. Each check costs one scrape credit. */
export const MONITOR_SCHEDULE = process.env.FIRECRAWL_MONITOR_SCHEDULE || "every 6 hours";

/** Upper bound on live monitors across all users, to protect the credit balance. */
export const MAX_LIVE_MONITORS = Number(process.env.FIRECRAWL_MAX_MONITORS || 25);

/**
 * Creates a Firecrawl Monitor for one watched page. Firecrawl scrapes it on a
 * schedule and posts a signed `monitor.page` webhook back to SolWatch when the
 * page changes.
 */
export async function createWatchMonitor(watch: { id: string; url: string; label: string }, appUrl: string) {
  const monitor = await firecrawl().createMonitor({
    name: `SolWatch · ${watch.label}`.slice(0, 100),
    schedule: { text: MONITOR_SCHEDULE },
    targets: [
      {
        type: "scrape",
        urls: [watch.url],
        scrapeOptions: { formats: ["markdown"], onlyMainContent: true },
      },
    ],
    webhook: {
      url: `${appUrl}/api/webhooks/firecrawl`,
      events: ["monitor.page"],
      metadata: { watchId: watch.id },
    },
    retentionDays: 7,
  });
  return monitor.id;
}

export async function setWatchMonitorActive(monitorId: string, active: boolean) {
  await firecrawl().updateMonitor(monitorId, { status: active ? "active" : "paused" });
}

export async function deleteWatchMonitor(monitorId: string) {
  await firecrawl().deleteMonitor(monitorId);
}

/** Starts a check right away; the result arrives through the same webhook. */
export async function runWatchMonitor(monitorId: string) {
  await firecrawl().runMonitor(monitorId);
}
