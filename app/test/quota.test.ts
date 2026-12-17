import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
vi.mock("@/lib/supabase/admin", () => ({ createSupabaseAdmin: () => ({ rpc }) }));

const { GUEST_BUDGETS, MAX_MANUAL_ACTIONS, takeDailyBudget, takeManualAction } = await import("@/lib/quota");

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

describe("daily budgets shared by all guests", () => {
  beforeEach(() => rpc.mockReset());

  it("counts one use of the shared budget", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    await expect(takeDailyBudget(GUEST_BUDGETS.agentSessions)).resolves.toBe(true);
    expect(rpc).toHaveBeenCalledWith("take_daily_budget", { p_key: "guest-agent-sessions", p_limit: 5 });
  });

  it("refuses once the budget is used up", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    await expect(takeDailyBudget(GUEST_BUDGETS.newVoices)).resolves.toBe(false);
  });

  it("fails closed when the counter is unavailable", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    rpc.mockResolvedValue({ data: null, error: { message: "function does not exist" } });
    await expect(takeDailyBudget(GUEST_BUDGETS.newVoices)).resolves.toBe(false);
  });
});
