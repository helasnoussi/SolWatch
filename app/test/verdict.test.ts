import { describe, expect, it } from "vitest";
import { VerdictSchema } from "@/lib/analyze";

const valid = {
  is_significant: true,
  already_reported: false,
  title: "Quillfern pauses its SOL/USDC pool",
  summary: "Deposits and borrows are paused while the team investigates.",
  severity: 3,
  category: "security",
  published_on: "2026-12-11" as string | null,
};

describe("Claude verdict schema", () => {
  it("accepts a well-formed alert", () => {
    expect(VerdictSchema.parse(valid)).toEqual(valid);
  });

  it("only allows the three severities the program stores", () => {
    for (const severity of [0, 4, 2.5]) {
      expect(VerdictSchema.safeParse({ ...valid, severity }).success).toBe(false);
    }
  });

  it("only allows categories the program knows", () => {
    expect(VerdictSchema.safeParse({ ...valid, category: "memecoin" }).success).toBe(false);
  });

  it("accepts an item with no date", () => {
    expect(VerdictSchema.safeParse({ ...valid, published_on: null }).success).toBe(true);
  });

  it("requires every field", () => {
    const missing: Partial<typeof valid> = { ...valid };
    delete missing.summary;
    expect(VerdictSchema.safeParse(missing).success).toBe(false);
  });
});

describe("already reported items", () => {
  it("lists recent alerts for the agent, or nothing when there are none", async () => {
    const { alreadyReported } = await import("@/lib/analyze");
    expect(alreadyReported([])).toBe("");
    expect(alreadyReported(undefined)).toBe("");
    expect(alreadyReported([{ title: "Agave v4.5.2", published_on: "2026-12-22" }, { title: "JIP-43", published_on: null }])).toBe(
      "<already_reported>\n- Agave v4.5.2 (published 2026-12-22)\n- JIP-43\n</already_reported>\n\n",
    );
  });
});
