import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";
import { NextResponse } from "next/server";
import { createSupabaseServer } from "@/lib/supabase/server";

/**
 * Short-lived WebRTC token for the ElevenAgents voice analyst. The agent is
 * private (auth enabled), so only signed-in SolWatch users can talk to it.
 */
export async function GET() {
  const supabase = await createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const agentId = process.env.ELEVENLABS_AGENT_ID;
  if (!agentId) return NextResponse.json({ error: "voice agent not configured" }, { status: 503 });

  const client = new ElevenLabsClient({ apiKey: process.env.ELEVENLABS_API_KEY });
  const { token } = await client.conversationalAi.conversations.getWebrtcToken({ agentId });
  return NextResponse.json({ token });
}
