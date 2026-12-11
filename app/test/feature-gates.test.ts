import { describe, expect, it } from "vitest";
import { FEATURE_GATES_URL, gateState, renderFeatureGates, type Schedule } from "@/lib/feature-gates";
import { isApiSource } from "@/lib/api-sources";
import { SUGGESTED_SOURCES } from "@/lib/suggested-sources";

const gate = (id: string, title: string) => ({ "Feature ID": id, Title: title });
const schedule = (stages: Partial<Record<string, ReturnType<typeof gate>[]>>): Schedule => ({
  "Fully Activated": [],
  "Pending Mainnet Beta Activation": [],
  "Pending Devnet Activation": [],
  "Pending Testnet Activation": [],
  ...(stages as Schedule),
});

const rent = gate("RENT", "SIMD-0437-4: Set lamports per byte to 1322");
const shred = gate("SHRED", "SIMD-0504: Stricter shred validation");

describe("Solana feature activations source", () => {
  it("is a suggested official source read through its API, never scraped", () => {
    expect(SUGGESTED_SOURCES.some((s) => s.url === FEATURE_GATES_URL)).toBe(true);
    expect(isApiSource(FEATURE_GATES_URL)).toBe(true);
  });

  it("reports features that moved stage, with what the move means", () => {
    const before = gateState(schedule({ "Pending Testnet Activation": [rent, shred] }));
    const after = gateState(
      schedule({ "Pending Mainnet Beta Activation": [rent], "Pending Testnet Activation": [shred] }),
    );
    const { diff } = renderFeatureGates(after, before);
    expect(diff).toContain(
      "- NEXT FOR MAINNET (active on testnet and devnet): SIMD-0437-4: Set lamports per byte to 1322",
    );
    expect(diff).not.toContain("SIMD-0504");
  });

  it("names a mainnet activation and a newly scheduled feature", () => {
    const before = gateState(schedule({ "Pending Mainnet Beta Activation": [rent] }));
    const after = gateState(schedule({ "Fully Activated": [rent], "Pending Testnet Activation": [shred] }));
    const { diff } = renderFeatureGates(after, before);
    expect(diff).toContain("- ACTIVATED ON MAINNET: SIMD-0437-4");
    expect(diff).toContain("- SCHEDULED (pending testnet): SIMD-0504");
  });

  it("only wakes the agent when a stage changes, not on wording edits", () => {
    const a = renderFeatureGates(gateState(schedule({ "Pending Testnet Activation": [rent] })), null).markdown;
    const reworded = gateState(schedule({ "Pending Testnet Activation": [{ ...rent, Title: "Rent cut, step 4" }] }));
    expect(renderFeatureGates(reworded, null).markdown).toBe(a);
  });

  it("has nothing to report on a first reading", () => {
    expect(renderFeatureGates(gateState(schedule({})), null).diff).toMatch(/First reading/);
  });
});
