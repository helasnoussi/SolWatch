import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";
import { NextResponse } from "next/server";
import {
  DAILY_LIMIT_MESSAGE,
  GUEST_AGENT_LIMIT_MESSAGE,
  GUEST_BUDGETS,
  takeDailyBudget,
  takeManualAction,
} from "@/lib/quota";
import { createSupabaseServer } from "@/lib/supabase/server";

/**
 * Short-lived signed URL for the ElevenAgents voice analyst. The agent is
 * private (auth enabled), so only signed-in SolWatch users can talk to it.
 * Each session counts as a manual action, and guests share a daily budget.
 */
export async function GET() {
  const supabase = await createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const agentId = process.env.ELEVENLABS_AGENT_ID;
  if (!agentId) return NextResponse.json({ error: "voice agent not configured" }, { status: 503 });

  if (user.is_anonymous && !(await takeDailyBudget(GUEST_BUDGETS.agentSessions))) {
    return NextResponse.json({ error: GUEST_AGENT_LIMIT_MESSAGE }, { status: 429 });
  }
  if (!(await takeManualAction(user.id))) {
    return NextResponse.json({ error: DAILY_LIMIT_MESSAGE }, { status: 429 });
  }

  const client = new ElevenLabsClient({ apiKey: process.env.ELEVENLABS_API_KEY });
  const { signedUrl } = await client.conversationalAi.conversations.getSignedUrl({ agentId });
  return NextResponse.json({ signedUrl });
}
