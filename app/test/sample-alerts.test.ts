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
    // Like Postgres: an existing row with the same key is kept (alerts: by id, watches: by user and URL).
    upsert: (input: Record<string, unknown> | Record<string, unknown>[]) => {
      const same = (a: Record<string, unknown>, b: Record<string, unknown>) =>
        name === "alerts" ? a.id === b.id : a.user_id === b.user_id && a.url === b.url;
      const list = (Array.isArray(input) ? input : [input]).map((r) => {
        const existing = state[name].find((e) => same(e, r));
        if (existing) return existing;
        const row = { id: r.id ?? `w${state[name].length}`, ...r };
        state[name].push(row);
        return row;
      });
      return {
        select: () => ({ single: async () => ({ data: list[0], error: null }) }),
        then: (resolve: (r: unknown) => void) => resolve({ error: null }),
      };
    },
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
        copy: async (from: string, to: string) => {
          if (state.copies.some(([, t]) => t === to)) return { error: { message: "The resource already exists" } };
          state.copies.push([from, to]);
          return { error: null };
        },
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

const { seedSampleAlerts, sampleCopyId, sampleIdsFor, SAMPLE_ALERT_IDS, SAMPLES_COPIED } = await import("@/lib/sample-alerts");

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
    expect(mine).toHaveLength(SAMPLES_COPIED);
    expect(mine[0].title).toBe(`title ${SAMPLE_ALERT_IDS[0]}`);
    const demoWatch = state.watches.find((w) => w.user_id === "guest");
    expect(demoWatch?.url).toBe(`${origin}/demo`);
    for (const a of mine) {
      expect(SAMPLE_ALERT_IDS).not.toContain(a.id);
      expect(a.watch_id).toBe(demoWatch?.id);
      expect(a.audio_path).toBe(`guest/${a.id}.mp3`);
      expect(String(a.alert_pda)).toMatch(/^pda-/);
    }
    expect(state.copies).toHaveLength(SAMPLES_COPIED);
    expect(state.metadata?.samples_seeded).toBe(true);
  });

  it("copies the samples in the account's language, voice made on first listen", async () => {
    const french = sampleIdsFor("fr");
    state.alerts.push(
      ...french.map((id) => ({ id, user_id: "owner", watch_id: "src-watch", title: `titre ${id}`, audio_path: null })),
    );
    await seedSampleAlerts(guest, origin, "fr");

    const mine = state.alerts.filter((a) => a.user_id === "guest");
    expect(mine.map((a) => a.title)).toEqual([`titre ${french[0]}`]);
    for (const a of mine) expect(a.audio_path).toBeNull();
    expect(state.copies).toHaveLength(0);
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

  it("copies the samples once when two first loads race", async () => {
    await Promise.all([seedSampleAlerts(guest, origin), seedSampleAlerts(guest, origin)]);

    const mine = state.alerts.filter((a) => a.user_id === "guest");
    expect(mine).toHaveLength(SAMPLES_COPIED);
    expect(state.watches.filter((w) => w.user_id === "guest")).toHaveLength(1);
    for (const a of mine) expect(a.audio_path).toBe(`guest/${a.id}.mp3`);
  });
});

describe("sample ids per language", () => {
  it("has the three samples in every other alert language", () => {
    for (const code of ["fr", "es", "de", "pt", "it", "tr", "hi", "ja", "ko", "zh", "ar"]) {
      const ids = sampleIdsFor(code);
      expect(ids).toHaveLength(SAMPLE_ALERT_IDS.length);
      expect(ids.some((id) => SAMPLE_ALERT_IDS.includes(id))).toBe(false);
    }
  });

  it("falls back to the English originals", () => {
    expect(sampleIdsFor("en")).toEqual(SAMPLE_ALERT_IDS);
    expect(sampleIdsFor("xx")).toEqual(SAMPLE_ALERT_IDS);
  });
});

describe("sample copy ids", () => {
  it("are stable, distinct per user and sample, and valid UUIDs", () => {
    const id = sampleCopyId("u1", "s1");
    expect(sampleCopyId("u1", "s1")).toBe(id);
    expect(sampleCopyId("u2", "s1")).not.toBe(id);
    expect(sampleCopyId("u1", "s2")).not.toBe(id);
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});
