/**
 * Anza's feature gate tracker: which protocol changes are scheduled or
 * activated on testnet, devnet and mainnet. Read from its machine-readable
 * JSON (free, no Firecrawl). The JSON has no dates, so the last state read is
 * kept in `source_snapshots` to tell what moved.
 */
export const FEATURE_GATES_URL = "https://github.com/anza-xyz/agave/wiki/Feature-Gate-Tracker-Schedule";

const SCHEDULE_JSON = "https://raw.githubusercontent.com/wiki/anza-xyz/agave/feature-gate-tracker-schedule.json";

type Gate = { "Feature ID": string; Title: string | null; "Testnet Epoch"?: number | null; "Devnet Epoch"?: number | null };
export type Schedule = Record<string, Gate[]>;

/** Feature id → stage and title: all that matters to detect a move. */
export type GateState = Record<string, { stage: string; title: string }>;

const STAGE_NEWS: Record<string, string> = {
  "Fully Activated": "ACTIVATED ON MAINNET",
  "Pending Mainnet Beta Activation": "NEXT FOR MAINNET (active on testnet and devnet)",
  "Pending Devnet Activation": "NEXT FOR DEVNET",
  "Pending Testnet Activation": "SCHEDULED (pending testnet)",
};

const cleanTitle = (title: string | null, id: string) => (title ?? id).replace(/Feature Gate:\s*$/, "").trim();

/** Pure: the schedule reduced to each feature's stage. */
export function gateState(schedule: Schedule): GateState {
  const state: GateState = {};
  for (const [stage, gates] of Object.entries(schedule)) {
    for (const g of gates) state[g["Feature ID"]] = { stage, title: cleanTitle(g.Title, g["Feature ID"]) };
  }
  return state;
}

/**
 * Pure: the text hashed to detect a change (stages only, so wording edits do
 * not wake the agent) and, against the previous state, what moved.
 */
export function renderFeatureGates(next: GateState, previous: GateState | null): { markdown: string; diff: string } {
  const markdown = Object.keys(next)
    .sort()
    .map((id) => `${id} ${next[id].stage}`)
    .join("\n");

  if (!previous) {
    return { markdown, diff: "First reading of Solana's feature gate schedule: nothing to compare yet." };
  }
  const moves = Object.keys(next)
    .filter((id) => previous[id]?.stage !== next[id].stage)
    .map((id) => `- ${STAGE_NEWS[next[id].stage] ?? next[id].stage}: ${next[id].title}`);
  return {
    markdown,
    diff: moves.length
      ? [
          "Solana feature gate schedule (Anza), protocol changes that moved since the last check.",
          "Most are low-level runtime changes; only those that change costs, fees, rent, inflation, accounts or what users can do matter to them.",
          "",
          ...moves,
        ].join("\n")
      : "Solana's feature gate schedule changed, but no feature moved to another stage.",
  };
}

/** Reads the schedule; `commit` saves it as the new reference once the change was handled. */
export async function fetchFeatureGates() {
  const { createSupabaseAdmin } = await import("./supabase/admin");
  const res = await fetch(SCHEDULE_JSON, { signal: AbortSignal.timeout(10_000), cache: "no-store" });
  if (!res.ok) throw new Error(`feature gate schedule: HTTP ${res.status}`);
  const next = gateState((await res.json()) as Schedule);

  const db = createSupabaseAdmin();
  const { data, error } = await db.from("source_snapshots").select("snapshot").eq("url", FEATURE_GATES_URL).maybeSingle();
  if (error) throw new Error(`reading snapshot: ${error.message}`);

  return {
    ...renderFeatureGates(next, (data?.snapshot as GateState | undefined) ?? null),
    commit: async () => {
      const { error: e } = await db
        .from("source_snapshots")
        .upsert({ url: FEATURE_GATES_URL, snapshot: next, updated_at: new Date().toISOString() });
      if (e) console.error("Feature gate snapshot not saved:", e.message);
    },
  };
}
