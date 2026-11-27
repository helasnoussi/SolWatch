import "server-only";
import { analyzeChange } from "./analyze";
import { scrapePage } from "./firecrawl";
import { sha256, toHex } from "./hash";
import { logAlertOnchain } from "./solana/agent";
import { LANGUAGES, isLanguageCode } from "./languages";
import { createSupabaseAdmin } from "./supabase/admin";
import { speak } from "./voice";

export type Watch = {
  id: string;
  user_id: string;
  url: string;
  label: string;
  last_content_hash: string | null;
};

export type CheckResult =
  | { status: "baseline" | "unchanged" | "insignificant" }
  | { status: "alert"; alertId: string; errors: string[] }
  | { status: "error"; error: string };

const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * One agent cycle for a watched page:
 * Firecrawl scrape → Claude verdict → (ElevenLabs voice ‖ Solana proof) → Supabase row.
 * Voice and on-chain proof are best effort: the alert is saved even if one fails.
 */
export async function checkWatch(watch: Watch): Promise<CheckResult> {
  const db = createSupabaseAdmin();
  const markStatus = (status: string, contentHash?: string) =>
    db
      .from("watches")
      .update({
        last_checked_at: new Date().toISOString(),
        last_status: status,
        ...(contentHash ? { last_content_hash: contentHash } : {}),
      })
      .eq("id", watch.id);

  try {
    const page = await scrapePage(watch.url, `watch-${watch.id}`);
    const contentHash = toHex(sha256(page.markdown));

    if (!watch.last_content_hash) {
      await markStatus("baseline", contentHash);
      return { status: "baseline" };
    }
    if (contentHash === watch.last_content_hash || page.changeStatus === "same") {
      await markStatus("unchanged");
      return { status: "unchanged" };
    }

    const { data: profile } = await db
      .from("profiles")
      .select("language")
      .eq("user_id", watch.user_id)
      .maybeSingle();
    const code = profile?.language ?? "en";
    const verdict = await analyzeChange({
      url: watch.url,
      label: watch.label,
      diff: page.diff,
      markdown: page.markdown,
      language: isLanguageCode(code) ? LANGUAGES[code] : "English",
    });
    if (!verdict.is_significant) {
      await markStatus("insignificant", contentHash);
      return { status: "insignificant" };
    }

    const alertId = crypto.randomUUID();
    const urlHash = sha256(watch.url);
    const summaryHash = sha256(verdict.summary);
    const audioPath = `${watch.user_id}/${alertId}.mp3`;

    const [voice, proof] = await Promise.allSettled([
      speak(`${verdict.title}. ${verdict.summary}`).then((mp3) =>
        db.storage.from("alert-audio").upload(audioPath, mp3, { contentType: "audio/mpeg" }),
      ),
      logAlertOnchain({
        urlHash,
        contentHash: sha256(page.markdown),
        summaryHash,
        severity: verdict.severity,
        category: verdict.category,
      }),
    ]);

    const errors: string[] = [];
    const voiceOk = voice.status === "fulfilled" && !voice.value.error;
    if (voice.status === "rejected") errors.push(`voice: ${errorMessage(voice.reason)}`);
    else if (voice.value.error) errors.push(`audio upload: ${voice.value.error.message}`);
    if (proof.status === "rejected") errors.push(`solana: ${errorMessage(proof.reason)}`);

    const { error } = await db.from("alerts").insert({
      id: alertId,
      user_id: watch.user_id,
      watch_id: watch.id,
      title: verdict.title,
      summary: verdict.summary,
      severity: verdict.severity,
      category: verdict.category,
      diff: page.diff?.slice(0, 10_000) ?? null,
      url_hash: toHex(urlHash),
      content_hash: contentHash,
      summary_hash: toHex(summaryHash),
      audio_path: voiceOk ? audioPath : null,
      tx_signature: proof.status === "fulfilled" ? proof.value.signature : null,
      alert_pda: proof.status === "fulfilled" ? proof.value.alertPda : null,
      errors,
    });
    if (error) throw new Error(`saving alert: ${error.message}`);

    await markStatus("alert", contentHash);
    return { status: "alert", alertId, errors };
  } catch (e) {
    await markStatus(`error: ${errorMessage(e)}`.slice(0, 300));
    return { status: "error", error: errorMessage(e) };
  }
}
