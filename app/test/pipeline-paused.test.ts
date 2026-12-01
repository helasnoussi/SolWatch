import { beforeEach, describe, expect, it, vi } from "vitest";

const updates: Record<string, unknown>[] = [];
const scrapePage = vi.fn();
const analyzeChange = vi.fn();
const logAlertOnchain = vi.fn();

vi.mock("@/lib/firecrawl", () => ({ scrapePage }));
vi.mock("@/lib/analyze", () => ({ analyzeChange }));
vi.mock("@/lib/voice", () => ({ speak: vi.fn() }));
vi.mock("@/lib/solana/agent", () => ({ logAlertOnchain }));
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdmin: () => ({
    from: () => ({
      update: (row: Record<string, unknown>) => {
        updates.push(row);
        return { eq: async () => ({}) };
      },
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }),
    }),
  }),
}));

const { checkWatch, PAUSED_STATUS } = await import("@/lib/pipeline");

const watch = { id: "w1", user_id: "u1", url: "https://example.com", label: "Example", last_content_hash: "old" };

describe("check when a provider is out of credits", () => {
  beforeEach(() => {
    updates.length = 0;
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("pauses when Claude fails, without touching voice or Solana", async () => {
    scrapePage.mockResolvedValue({ markdown: "new text", changeStatus: "changed", diff: "+new" });
    analyzeChange.mockRejectedValue(new Error("400 Your credit balance is too low"));

    expect(await checkWatch(watch)).toEqual({ status: "paused" });
    expect(updates.at(-1)?.last_status).toBe(PAUSED_STATUS);
    expect(logAlertOnchain).not.toHaveBeenCalled();
  });

  it("pauses when Firecrawl fails", async () => {
    scrapePage.mockRejectedValue(new Error("402 Payment Required"));

    expect(await checkWatch(watch)).toEqual({ status: "paused" });
    expect(analyzeChange).not.toHaveBeenCalled();
  });
});
