import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/monitors", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({}));

const { needsMonitor, planMissingMonitors, planMonitorAssignments, planMonitorCleanup } = await import(
  "@/lib/shared-monitors"
);
const { groupByUrl } = await import("@/lib/watch-groups");

const A = "https://solana.com/news";
const B = "https://www.helius.dev/blog";
const NOW = Date.parse("2026-12-10T12:00:00Z");
const OLD = "2026-11-27T10:00:00Z";

describe("one Firecrawl monitor per URL", () => {
  it("groups watches by URL in order", () => {
    const groups = groupByUrl([
      { url: A, id: 1 },
      { url: B, id: 2 },
      { url: A, id: 3 },
    ]);
    expect(groups.map((g) => g.map((w) => w.id))).toEqual([[1, 3], [2]]);
  });

  it("points every watch of a URL at the monitor of an active watch", () => {
    const assign = planMonitorAssignments([
      { id: "w1", url: A, active: false, firecrawl_monitor_id: "m1" },
      { id: "w2", url: A, active: true, firecrawl_monitor_id: "m2" },
      { id: "w3", url: A, active: true, firecrawl_monitor_id: null },
      { id: "w4", url: B, active: true, firecrawl_monitor_id: null },
    ]);
    expect(assign).toEqual([{ monitorId: "m2", watchIds: ["w1", "w3"] }]);
  });

  it("leaves URLs that already share one monitor alone", () => {
    expect(
      planMonitorAssignments([
        { id: "w1", url: A, active: true, firecrawl_monitor_id: "m1" },
        { id: "w2", url: A, active: false, firecrawl_monitor_id: "m1" },
      ]),
    ).toEqual([]);
  });
});

describe("monitor cleanup against what Firecrawl really runs", () => {
  const watches = [
    { id: "w1", url: A, active: true, firecrawl_monitor_id: "kept-active" },
    { id: "w2", url: A, active: false, firecrawl_monitor_id: "kept-active" },
    { id: "w3", url: B, active: false, firecrawl_monitor_id: "kept-idle" },
  ];

  it("deletes orphans, including ones a failed run left behind, and fixes statuses", () => {
    const plan = planMonitorCleanup(
      [
        { id: "kept-active", status: "paused", createdAt: OLD },
        { id: "kept-idle", status: "active", createdAt: OLD },
        { id: "orphan", status: "active", createdAt: OLD },
        { id: "orphan-paused", status: "paused", createdAt: OLD },
      ],
      watches,
      NOW,
    );
    expect(plan.remove).toEqual(["orphan", "orphan-paused"]);
    expect(plan.status).toEqual([
      { monitorId: "kept-active", active: true },
      { monitorId: "kept-idle", active: false },
    ]);
  });

  it("does nothing when everything already matches", () => {
    const plan = planMonitorCleanup(
      [
        { id: "kept-active", status: "active", createdAt: OLD },
        { id: "kept-idle", status: "paused", createdAt: OLD },
        { id: "gone", status: "deleted", createdAt: OLD },
      ],
      watches,
      NOW,
    );
    expect(plan).toEqual({ remove: [], status: [], reschedule: [] });
  });

  it("spares a just-created monitor whose watch row is not updated yet", () => {
    const plan = planMonitorCleanup([{ id: "new", status: "active", createdAt: "2026-12-10T11:58:00Z" }], watches, NOW);
    expect(plan.remove).toEqual([]);
  });

  it("moves monitors still on an old schedule to the current one", () => {
    const plan = planMonitorCleanup(
      [
        { id: "kept-active", status: "active", createdAt: OLD, schedule: { cron: "0 */6 * * *" } },
        { id: "kept-idle", status: "paused", createdAt: OLD, schedule: { cron: "0 */12 * * *" } },
        { id: "orphan", status: "active", createdAt: OLD, schedule: { cron: "0 */6 * * *" } },
        { id: "gone", status: "deleted", createdAt: OLD, schedule: { cron: "0 */6 * * *" } },
      ],
      watches,
      NOW,
      "0 */12 * * *",
    );
    expect(plan.reschedule).toEqual(["kept-active"]);
    expect(plan.remove).toEqual(["orphan"]);
  });

  it("leaves schedules alone when no schedule is given", () => {
    const plan = planMonitorCleanup(
      [{ id: "kept-active", status: "active", createdAt: OLD, schedule: { cron: "0 */6 * * *" } }],
      watches,
      NOW,
    );
    expect(plan.reschedule).toEqual([]);
  });
});

describe("monitors for pages that never got one", () => {
  const ANZA = "https://www.anza.xyz/blog";
  const DRIFT = "https://www.drift.trade/updates";
  const STATUS = "https://status.solana.com";
  const watches = [
    { id: "w1", url: A, active: true, firecrawl_monitor_id: "m1" },
    { id: "w2", url: ANZA, active: true, firecrawl_monitor_id: null },
    { id: "w3", url: ANZA, active: false, firecrawl_monitor_id: null },
    { id: "w4", url: DRIFT, active: false, firecrawl_monitor_id: null },
    { id: "w5", url: STATUS, active: true, firecrawl_monitor_id: null },
    { id: "w6", url: B, active: true, firecrawl_monitor_id: null },
  ];

  it("gives one to each actively watched page without one, never to API sources", () => {
    expect(planMissingMonitors(watches, 1, 25)).toEqual([ANZA, B]);
  });

  it("stays within the monitor cap", () => {
    expect(planMissingMonitors(watches, 24, 25)).toEqual([ANZA]);
    expect(planMissingMonitors(watches, 25, 25)).toEqual([]);
    expect(planMissingMonitors(watches, 30, 25)).toEqual([]);
  });
});

describe("sources moved to an API reading", () => {
  it("lose their monitor even while watched", () => {
    const forum = "https://forum.solana.com/latest";
    const plan = planMonitorCleanup(
      [{ id: "forum-monitor", status: "active", createdAt: OLD }],
      [{ id: "w1", url: forum, active: true, firecrawl_monitor_id: "forum-monitor" }],
      NOW,
    );
    expect(plan.remove).toEqual(["forum-monitor"]);
    expect(planMonitorAssignments([{ id: "w1", url: forum, active: true, firecrawl_monitor_id: "m" }])).toEqual([]);
  });
});

describe("Vercel preview pages", () => {
  const PREVIEW = "https://sol-watch-git-csp-nonce-sol-watch.vercel.app/demo";
  const HASHED = "https://sol-watch-8f3k2ab9x-sol-watch.vercel.app/demo";

  it("never need a monitor, unlike production and other sites", () => {
    expect(needsMonitor(PREVIEW)).toBe(false);
    expect(needsMonitor(HASHED)).toBe(false);
    expect(needsMonitor("https://sol-watch-phi.vercel.app/demo")).toBe(true);
    expect(needsMonitor("https://other-blog.vercel.app/posts")).toBe(true);
    expect(needsMonitor(A)).toBe(true);
    expect(needsMonitor("https://status.solana.com")).toBe(false);
  });

  it("get no new monitor and lose the one they have", () => {
    expect(planMissingMonitors([{ id: "w1", url: PREVIEW, active: true, firecrawl_monitor_id: null }], 0, 25)).toEqual([]);
    const plan = planMonitorCleanup(
      [{ id: "preview-monitor", status: "active", createdAt: OLD }],
      [{ id: "w1", url: PREVIEW, active: true, firecrawl_monitor_id: "preview-monitor" }],
      NOW,
    );
    expect(plan.remove).toEqual(["preview-monitor"]);
  });
});
