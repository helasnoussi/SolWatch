import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/monitors", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({}));

const { planMonitorDedup } = await import("@/lib/shared-monitors");
const { groupByUrl } = await import("@/lib/watch-groups");

const A = "https://solana.com/news";
const B = "https://forum.jito.network/latest";

describe("one Firecrawl monitor per URL", () => {
  it("groups watches by URL in order", () => {
    const groups = groupByUrl([{ url: A, id: 1 }, { url: B, id: 2 }, { url: A, id: 3 }]);
    expect(groups.map((g) => g.map((w) => w.id))).toEqual([[1, 3], [2]]);
  });

  it("keeps the monitor of an active watch and deletes the duplicates", () => {
    const plan = planMonitorDedup([
      { id: "w1", url: A, active: false, firecrawl_monitor_id: "m1" },
      { id: "w2", url: A, active: true, firecrawl_monitor_id: "m2" },
      { id: "w3", url: A, active: true, firecrawl_monitor_id: null },
      { id: "w4", url: A, active: true, firecrawl_monitor_id: "m3" },
    ]);
    expect(plan).toEqual({
      assign: [{ monitorId: "m2", watchIds: ["w1", "w3", "w4"] }],
      remove: ["m1", "m3"],
      status: [{ monitorId: "m2", active: true }],
    });
  });

  it("leaves URLs that already share one monitor alone", () => {
    const plan = planMonitorDedup([
      { id: "w1", url: A, active: true, firecrawl_monitor_id: "m1" },
      { id: "w2", url: A, active: false, firecrawl_monitor_id: "m1" },
      { id: "w3", url: B, active: true, firecrawl_monitor_id: null },
    ]);
    expect(plan).toEqual({ assign: [], remove: [], status: [] });
  });

  it("pauses the kept monitor when nobody watches the URL any more", () => {
    const plan = planMonitorDedup([
      { id: "w1", url: B, active: false, firecrawl_monitor_id: "m1" },
      { id: "w2", url: B, active: false, firecrawl_monitor_id: "m2" },
    ]);
    expect(plan.status).toEqual([{ monitorId: "m1", active: false }]);
    expect(plan.remove).toEqual(["m2"]);
  });

  it("gives a monitor-less watch the URL's monitor", () => {
    const plan = planMonitorDedup([
      { id: "w1", url: B, active: true, firecrawl_monitor_id: "m1" },
      { id: "w2", url: B, active: true, firecrawl_monitor_id: null },
    ]);
    expect(plan).toEqual({ assign: [{ monitorId: "m1", watchIds: ["w2"] }], remove: [], status: [] });
  });
});
