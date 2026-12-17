import "server-only";
import { createSupabaseAdmin } from "./supabase/admin";
import { GUEST_BUDGETS, takeDailyBudget } from "./quota";
import { speak } from "./voice";

const BUCKET = "alert-audio";

export type VoiceAlert = {
  id: string;
  user_id: string;
  title: string;
  summary: string;
  audio_path: string | null;
};

/** ElevenLabs refused or failed: the alert itself is fine, the user can retry later. */
export class VoiceUnavailable extends Error {}

/** The text read aloud for an alert. */
export const spokenText = (alert: Pick<VoiceAlert, "title" | "summary">) => `${alert.title}. ${alert.summary}`;

/**
 * Returns the storage path of the alert's voice, creating it on first listen.
 * Voices are no longer generated for every alert: only the ones someone plays
 * cost ElevenLabs credits. When another alert already has a voice for the exact
 * same text, its file is copied instead of paying for a second one.
 * New voices for guests come out of a daily budget shared by all guests.
 */
export async function ensureAlertVoice(alert: VoiceAlert, guest: boolean): Promise<string> {
  if (alert.audio_path) return alert.audio_path;

  const db = createSupabaseAdmin();
  // Files stay under <user_id>/ so the owner can read them under the storage RLS policy.
  const path = `${alert.user_id}/${alert.id}.mp3`;

  const { data: twin } = await db
    .from("alerts")
    .select("audio_path")
    .eq("title", alert.title)
    .eq("summary", alert.summary)
    .not("audio_path", "is", null)
    .limit(1)
    .maybeSingle();

  const copied = twin?.audio_path
    ? !(await db.storage.from(BUCKET).copy(twin.audio_path, path)).error
    : false;

  if (!copied) {
    if (guest && !(await takeDailyBudget(GUEST_BUDGETS.newVoices))) {
      throw new VoiceUnavailable("guest voice budget used up for today");
    }
    let mp3: Uint8Array;
    try {
      mp3 = await speak(spokenText(alert));
    } catch (e) {
      console.error("ElevenLabs unavailable:", e);
      throw new VoiceUnavailable(e instanceof Error ? e.message : String(e));
    }
    // upsert: two clicks racing on the same alert both end with the same file.
    const { error } = await db.storage
      .from(BUCKET)
      .upload(path, mp3, { contentType: "audio/mpeg", upsert: true });
    if (error) throw new Error(`audio upload: ${error.message}`);
  }

  const { error } = await db.from("alerts").update({ audio_path: path }).eq("id", alert.id);
  if (error) throw new Error(`saving audio path: ${error.message}`);
  return path;
}
