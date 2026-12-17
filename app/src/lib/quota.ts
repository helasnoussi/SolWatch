import "server-only";
import { createSupabaseAdmin } from "./supabase/admin";

/**
 * Dashboard actions an account can take per day (UTC) that spend scraping,
 * AI, voice and on-chain credits: "Check now", "Run monitor now", demo
 * announcements, voice analyst sessions. Scheduled checks (monitors, crons)
 * are not counted.
 */
export const MAX_MANUAL_ACTIONS = 20;

export const DAILY_LIMIT_MESSAGE = `Daily limit reached: ${MAX_MANUAL_ACTIONS} manual actions per day (checks, voice sessions). Scheduled checks keep running; try again tomorrow.`;

/**
 * Counts one manual action for the user; false once today's limit is
 * reached. Fails closed: if the counter cannot be read, the action is refused.
 */
export async function takeManualAction(userId: string): Promise<boolean> {
  const { data, error } = await createSupabaseAdmin().rpc("take_manual_action", {
    p_user: userId,
    p_limit: MAX_MANUAL_ACTIONS,
  });
  if (error) {
    console.error("Manual action counter unavailable:", error.message);
    return false;
  }
  return data === true;
}

/**
 * Caps shared by ALL guest accounts per day (UTC): guests are free to create,
 * so a per-account cap alone does not bound ElevenLabs spending.
 */
export const GUEST_BUDGETS = {
  /** Voice analyst conversations (billed per minute by ElevenAgents). */
  agentSessions: { key: "guest-agent-sessions", limit: 5 },
  /** Alert voices generated with ElevenLabs (copies of an existing voice are free). */
  newVoices: { key: "guest-new-voices", limit: 30 },
} as const;

export const GUEST_AGENT_LIMIT_MESSAGE =
  "Today's guest voice sessions are used up. Sign in with your email to talk to SolWatch, or try again tomorrow.";

/**
 * Counts one use of a shared daily budget; false once it is used up.
 * Fails closed, like takeManualAction.
 */
export async function takeDailyBudget(budget: { key: string; limit: number }): Promise<boolean> {
  const { data, error } = await createSupabaseAdmin().rpc("take_daily_budget", {
    p_key: budget.key,
    p_limit: budget.limit,
  });
  if (error) {
    console.error("Daily budget counter unavailable:", error.message);
    return false;
  }
  return data === true;
}
