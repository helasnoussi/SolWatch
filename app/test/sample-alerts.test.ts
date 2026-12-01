import { beforeEach, describe, expect, it, vi } from "vitest";
import type { User } from "@supabase/supabase-js";

/** Tiny in-memory stand-in for the Supabase admin client. */
const state = {
  alerts: [] as Record<string, unknown>[],
  watches: [] as Record<string, unknown>[],
  copies: [] as [string, string][],
  metadata: undefined as Record<string, unknown> | undefined,
};

function table(name: "alerts" | "watches") {
  const filters: [string, unknown][] = [];
  let ids: unknown[] | undefined;
  const rows = () =>
    state[name].filter((r) => filters.every(([k, v]) => r[k] === v) && (!ids || ids.includes(r.id)));
  const query = {
    select: () => query,
    eq: (k: string, v: unknown) => (filters.push([k, v]), query),
    in: (_k: string, v: unknown[]) => ((ids = v), Promise.resolve({ data: rows(), error: null })),
    maybeSingle: async () => ({ data: rows()[0] ?? null }),
    then: (resolve: (r: unknown) => void) => resolve({ count: rows().length }),
    insert: (input: Record<string, unknown> | Record<string, unknown>[]) => {
      const list = (Array.isArray(input) ? input : [input]).map((r) => ({ id: r.id ?? `w${state[name].length}`, ...r }));
      state[name].push(...list);
      return {
        select: () => ({ single: async () => ({ data: list[0], error: null }) }),
        then: (resolve: (r: unknown) => void) => resolve({ error: null }),
      };
    },
  };
  return query;
}

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdmin: () => ({
    from: (name: "alerts" | "watches") => table(name),
    storage: {
      from: () => ({
        copy: async (from: string, to: string) => (state.copies.push([from, to]), { error: null }),
      }),
    },
    auth: {
      admin: {
        updateUserById: async (_id: string, attrs: { app_metadata: Record<string, unknown> }) => {
          state.metadata = attrs.app_metadata;
        },
      },
    },
  }),
}));

const { seedSampleAlerts, SAMPLE_ALERT_IDS } = await import("@/lib/sample-alerts");

const origin = "https://solwatch.test";
const guest = { id: "guest", app_metadata: {} } as unknown as User;

describe("sample alerts for new accounts", () => {
  beforeEach(() => {
    state.watches = [{ id: "src-watch", user_id: "owner", url: `${origin}/demo` }];
    state.alerts = SAMPLE_ALERT_IDS.map((id) => ({
      id,
      user_id: "owner",
      watch_id: "src-watch",
      title: `title ${id}`,
      audio_path: `owner/${id}.mp3`,
      alert_pda: `pda-${id}`,
      tx_signature: `tx-${id}`,
    }));
    state.copies = [];
    state.metadata = undefined;
  });

  it("copies each sample with its audio and on-chain proof, under a demo watch", async () => {
    await seedSampleAlerts(guest, origin);

    const mine = state.alerts.filter((a) => a.user_id === "guest");
    expect(mine).toHaveLength(SAMPLE_ALERT_IDS.length);
    const demoWatch = state.watches.find((w) => w.user_id === "guest");
    expect(demoWatch?.url).toBe(`${origin}/demo`);
    for (const a of mine) {
      expect(SAMPLE_ALERT_IDS).not.toContain(a.id);
      expect(a.watch_id).toBe(demoWatch?.id);
      expect(a.audio_path).toBe(`guest/${a.id}.mp3`);
      expect(String(a.alert_pda)).toMatch(/^pda-/);
    }
    expect(state.copies).toHaveLength(SAMPLE_ALERT_IDS.length);
    expect(state.metadata?.samples_seeded).toBe(true);
  });

  it("does nothing once the account was seeded", async () => {
    await seedSampleAlerts({ ...guest, app_metadata: { samples_seeded: true } } as User, origin);
    expect(state.alerts.filter((a) => a.user_id === "guest")).toHaveLength(0);
  });

  it("skips accounts that already have alerts", async () => {
    state.alerts.push({ id: "own", user_id: "guest" });
    await seedSampleAlerts(guest, origin);
    expect(state.alerts.filter((a) => a.user_id === "guest")).toHaveLength(1);
    expect(state.metadata?.samples_seeded).toBe(true);
  });
});
