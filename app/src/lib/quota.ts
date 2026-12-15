import "server-only";
import { createSupabaseAdmin } from "./supabase/admin";

/**
 * Dashboard actions an account can take per day (UTC) that spend scraping,
 * AI and on-chain credits: "Check now", "Run monitor now", demo announcements.
 * Scheduled checks (monitors, crons) are not counted.
 */
export const MAX_MANUAL_ACTIONS = 20;

export const DAILY_LIMIT_MESSAGE = `Daily limit reached: ${MAX_MANUAL_ACTIONS} manual checks per day. Scheduled checks keep running; try again tomorrow.`;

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
