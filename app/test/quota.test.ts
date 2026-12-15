import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
vi.mock("@/lib/supabase/admin", () => ({ createSupabaseAdmin: () => ({ rpc }) }));

const { MAX_MANUAL_ACTIONS, takeManualAction } = await import("@/lib/quota");

describe("daily manual actions", () => {
  beforeEach(() => rpc.mockReset());

  it("counts the action against today's limit", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    await expect(takeManualAction("u1")).resolves.toBe(true);
    expect(rpc).toHaveBeenCalledWith("take_manual_action", { p_user: "u1", p_limit: MAX_MANUAL_ACTIONS });
  });

  it("refuses once the limit is reached (the function returns null)", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    await expect(takeManualAction("u1")).resolves.toBe(false);
  });

  it("fails closed when the counter is unavailable", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    rpc.mockResolvedValue({ data: null, error: { message: "function does not exist" } });
    await expect(takeManualAction("u1")).resolves.toBe(false);
  });
});
