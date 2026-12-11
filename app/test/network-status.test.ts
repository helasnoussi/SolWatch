import { describe, expect, it } from "vitest";
import { NETWORK_STATUS_URL, renderNetworkStatus, type StatusIncident } from "@/lib/network-status";
import { SUGGESTED_SOURCES } from "@/lib/suggested-sources";

const outage: StatusIncident = {
  id: "i1",
  name: "Mainnet Beta Outage",
  status: "monitoring",
  impact: "critical",
  created_at: "2026-12-11T10:00:00Z",
  updated_at: "2026-12-11T11:00:00Z",
  incident_updates: [
    { id: "u2", status: "monitoring", body: "Block production resumed.", created_at: "2026-12-11T11:00:00Z" },
    { id: "u1", status: "investigating", body: "Block production halted.", created_at: "2026-12-11T10:00:00Z" },
  ],
};
const old: StatusIncident = {
  ...outage,
  id: "i0",
  name: "Cluster Instability",
  status: "resolved",
  created_at: "2023-02-25T00:00:00Z",
  updated_at: "2023-02-25T12:00:00Z",
  incident_updates: [{ id: "u0", status: "resolved", body: "Resolved.", created_at: "2023-02-25T12:00:00Z" }],
};
const now = Date.parse("2026-12-11T11:05:00Z");

describe("Solana network status source", () => {
  it("is a suggested official source", () => {
    expect(SUGGESTED_SOURCES.some((s) => s.url === NETWORK_STATUS_URL)).toBe(true);
  });

  it("reports recent incident updates newest first, marking those after the last check", () => {
    const { diff } = renderNetworkStatus([outage, old], "2026-12-11T10:30:00Z", now);
    const lines = diff.split("\n").filter((l) => l.includes("Mainnet Beta Outage"));
    expect(lines).toEqual([
      "NEW - 2026-12-11T11:00:00Z · Mainnet Beta Outage (impact: critical) · monitoring: Block production resumed.",
      "- 2026-12-11T10:00:00Z · Mainnet Beta Outage (impact: critical) · investigating: Block production halted.",
    ]);
    expect(diff).not.toContain("Cluster Instability");
  });

  it("treats everything as new on a first check", () => {
    const { diff } = renderNetworkStatus([outage], null, now);
    expect(diff.match(/^NEW /gm)).toHaveLength(2);
  });

  it("says there is nothing to report when only old history changed", () => {
    expect(renderNetworkStatus([old], null, now).diff).toMatch(/No incident .* last 48 hours/);
  });

  it("changes the hashed text when an update is posted, not otherwise", () => {
    const before = renderNetworkStatus([outage, old], null, now).markdown;
    expect(renderNetworkStatus([outage, old], "2026-12-11T10:59:00Z", now).markdown).toBe(before);
    const resolved = {
      ...outage,
      incident_updates: [
        { id: "u3", status: "resolved", body: "Resolved.", created_at: "2026-12-11T12:00:00Z" },
        ...outage.incident_updates,
      ],
    };
    expect(renderNetworkStatus([resolved, old], null, now).markdown).not.toBe(before);
  });
});
