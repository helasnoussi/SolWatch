import { NextResponse } from "next/server";
import { ensureAlertVoice, VoiceUnavailable, type VoiceAlert } from "@/lib/alert-voice";
import { createSupabaseServer } from "@/lib/supabase/server";

export const maxDuration = 60;

/**
 * Play button / autoplay: returns a signed URL to the alert's voice, generating
 * it with ElevenLabs on first listen. Only the alert's owner can call it.
 */
export async function POST(_request: Request, ctx: RouteContext<"/api/alerts/[id]/voice">) {
  const { id } = await ctx.params;
  const supabase = await createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  // RLS only returns the row if it belongs to this user.
  const { data: alert } = await supabase
    .from("alerts")
    .select("id, user_id, title, summary, audio_path")
    .eq("id", id)
    .maybeSingle();
  if (!alert) return NextResponse.json({ error: "not found" }, { status: 404 });

  try {
    const path = await ensureAlertVoice(alert as VoiceAlert, user.is_anonymous ?? false);
    const { data, error } = await supabase.storage.from("alert-audio").createSignedUrl(path, 60 * 60);
    if (error || !data) throw new Error(`signing audio url: ${error?.message}`);
    return NextResponse.json({ url: data.signedUrl });
  } catch (e) {
    if (e instanceof VoiceUnavailable) {
      return NextResponse.json({ error: "voice unavailable" }, { status: 503 });
    }
    console.error("Voice failed:", e);
    return NextResponse.json({ error: "voice failed" }, { status: 500 });
  }
}
