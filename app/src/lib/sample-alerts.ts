import "server-only";
import { createHash } from "node:crypto";
import type { User } from "@supabase/supabase-js";
import type { LanguageCode } from "./languages";
import translations from "./sample-alert-translations.json";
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

/**
 * The same samples in the account's alert language: translated by
 * scripts/translate-samples.mts, each translation with its own proof.
 * English, or a language not translated yet, gets the originals.
 */
export function sampleIdsFor(language: string): string[] {
  const ids = (translations as Partial<Record<LanguageCode, string[]>>)[language as LanguageCode];
  return ids?.length === SAMPLE_ALERT_IDS.length ? ids : SAMPLE_ALERT_IDS;
}

/**
 * Only the first sample (the critical security alert) is copied: the dashboard
 * leads with real alerts from official sources, and this one shows what a
 * critical alert looks like, which no real source has produced yet.
 */
export const SAMPLES_COPIED = 1;

const DEMO_LABEL = "Quillfern Finance blog (demo)";

/**
 * Copies the sample alerts (and their audio) into a new account, once.
 * The copies keep the original hashes, transaction and alert account, so
 * "Verify on-chain proof" checks them against the same Solana record.
 * Best effort: a failure is logged and the dashboard still loads.
 */
export async function seedSampleAlerts(user: User, origin: string, language = "en") {
  if (user.app_metadata?.samples_seeded) return;
  const db = createSupabaseAdmin();
  try {
    const { count } = await db
      .from("alerts")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id);
    if ((count ?? 0) === 0) {
      await copySamples(db, user.id, `${origin}/demo`, sampleIdsFor(language).slice(0, SAMPLES_COPIED));
    }
    await db.auth.admin.updateUserById(user.id, {
      app_metadata: { ...user.app_metadata, samples_seeded: true },
    });
  } catch (e) {
    console.error("Sample alerts not seeded:", e);
  }
}

/**
 * The id of a user's copy of a sample alert, the same on every call. Two
 * dashboard loads racing on a new account insert the same ids, so the second
 * insert is ignored instead of adding duplicates that the live feed would
 * announce (jingle and voice) as new alerts.
 */
export function sampleCopyId(userId: string, sampleId: string): string {
  const hex = createHash("sha256").update(`${userId}:${sampleId}`).digest("hex");
  const variant = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

async function copySamples(
  db: ReturnType<typeof createSupabaseAdmin>,
  userId: string,
  demoUrl: string,
  sampleIds: string[],
) {
  const { data: samples, error } = await db.from("alerts").select("*").in("id", sampleIds);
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
    // Upsert: a racing load may have just added it (one watch per user and URL).
    const { data: watch, error: watchError } = await db
      .from("watches")
      .upsert({ user_id: userId, url: demoUrl, label: DEMO_LABEL }, { onConflict: "user_id,url" })
      .select("id")
      .single();
    if (watchError) throw watchError;
    watchId = watch.id as string;
  }

  const rows = await Promise.all(
    samples.map(async (sample) => {
      const id = sampleCopyId(userId, sample.id);
      let audioPath: string | null = null;
      if (sample.audio_path) {
        const target = `${userId}/${id}.mp3`;
        const { error: copyError } = await db.storage.from("alert-audio").copy(sample.audio_path, target);
        // "Already exists": a racing load copied it first, the file is there.
        if (copyError && !/exist/i.test(copyError.message)) console.error("Sample audio not copied:", copyError);
        else audioPath = target;
      }
      return { ...sample, id, user_id: userId, watch_id: watchId, audio_path: audioPath };
    }),
  );
  // Ids already there (a racing load) are skipped: no duplicate, no realtime INSERT.
  const { error: insertError } = await db.from("alerts").upsert(rows, { onConflict: "id", ignoreDuplicates: true });
  if (insertError) throw insertError;
}
