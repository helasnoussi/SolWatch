import "server-only";
import type { User } from "@supabase/supabase-js";
import { createSupabaseAdmin } from "./supabase/admin";

/**
 * Real alerts the agent produced on the demo blog, each with its voice file and
 * its proof on Solana devnet: one security, one governance, one pool launch.
 * New accounts get a copy so the dashboard shows a complete alert right away,
 * even while live analysis is paused.
 */
export const SAMPLE_ALERT_IDS = [
  "e814218b-a318-44a8-be5d-2521430a3239",
  "ce5d6ac0-251e-44c4-a66b-0b442c1a7a90",
  "62410c8f-a9ad-4746-8716-17a1a37e2bdb",
];

const DEMO_LABEL = "Quillfern Finance blog (demo)";

/**
 * Copies the sample alerts (and their audio) into a new account, once.
 * The copies keep the original hashes, transaction and alert account, so
 * "Verify on-chain proof" checks them against the same Solana record.
 * Best effort: a failure is logged and the dashboard still loads.
 */
export async function seedSampleAlerts(user: User, origin: string) {
  if (user.app_metadata?.samples_seeded) return;
  const db = createSupabaseAdmin();
  try {
    const { count } = await db
      .from("alerts")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id);
    if ((count ?? 0) === 0) await copySamples(db, user.id, `${origin}/demo`);
    await db.auth.admin.updateUserById(user.id, {
      app_metadata: { ...user.app_metadata, samples_seeded: true },
    });
  } catch (e) {
    console.error("Sample alerts not seeded:", e);
  }
}

async function copySamples(db: ReturnType<typeof createSupabaseAdmin>, userId: string, demoUrl: string) {
  const { data: samples, error } = await db.from("alerts").select("*").in("id", SAMPLE_ALERT_IDS);
  if (error) throw error;
  if (!samples?.length) return;

  // The alerts belong to the demo blog watch: reuse it, or add it without a Firecrawl monitor.
  const { data: existing } = await db
    .from("watches")
    .select("id")
    .eq("user_id", userId)
    .eq("url", demoUrl)
    .maybeSingle();
  let watchId = existing?.id as string | undefined;
  if (!watchId) {
    const { count } = await db
      .from("watches")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId);
    if ((count ?? 0) >= 5) return; // no room for the demo watch
    const { data: watch, error: watchError } = await db
      .from("watches")
      .insert({ user_id: userId, url: demoUrl, label: DEMO_LABEL })
      .select("id")
      .single();
    if (watchError) throw watchError;
    watchId = watch.id as string;
  }

  const rows = await Promise.all(
    samples.map(async (sample) => {
      const id = crypto.randomUUID();
      let audioPath: string | null = null;
      if (sample.audio_path) {
        const target = `${userId}/${id}.mp3`;
        const { error: copyError } = await db.storage.from("alert-audio").copy(sample.audio_path, target);
        if (copyError) console.error("Sample audio not copied:", copyError);
        else audioPath = target;
      }
      return { ...sample, id, user_id: userId, watch_id: watchId, audio_path: audioPath };
    }),
  );
  const { error: insertError } = await db.from("alerts").insert(rows);
  if (insertError) throw insertError;
}
