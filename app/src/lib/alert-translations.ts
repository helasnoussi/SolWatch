import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod/v4";
import { LANGUAGES, type LanguageCode } from "./languages";
import { missingTranslations, pickPublicAlerts } from "./public-alerts";
import { fetchPublicAlertRows } from "./public-alerts-db";
import { createSupabaseAdmin } from "./supabase/admin";

let client: Anthropic | undefined;

/** Every alert language but English, the language official sources are watched in. */
export const TRANSLATED_LANGUAGES = (Object.keys(LANGUAGES) as LanguageCode[]).filter((l) => l !== "en");

const Translation = z.object({ title: z.string(), summary: z.string() });
type Text = z.infer<typeof Translation>;

/** One alert's title and summary in another language. */
export async function translateAlert(text: Text, language: LanguageCode): Promise<Text> {
  client ??= new Anthropic();
  const response = await client.beta.messages.parse({
    // Shown to every new account in languages we cannot proofread: Sonnet, not
    // Haiku (Haiku made grammar mistakes in French on the sample alerts).
    model: "claude-sonnet-5-5",
    max_tokens: 2000,
    output_config: { effort: "low", format: betaZodOutputFormat(Translation) },
    system:
      `Translate an alert about the Solana ecosystem into fluent, grammatical, native ${LANGUAGES[language]}, as a native crypto journalist would write it. ` +
      "Keep names, tickers, version numbers, proposal and feature identifiers exactly as they are. " +
      "Keep every fact, number and date. The title stays short, like a news headline.",
    messages: [{ role: "user", content: JSON.stringify(text) }],
  });
  if (!response.parsed_output) throw new Error(`no translation (stop_reason: ${response.stop_reason})`);
  return response.parsed_output;
}

type Job = { contentHash: string; language: LanguageCode; text: Text };

/** Translates and saves each job; one failure does not lose the others. Returns how many were saved. */
async function run(jobs: Job[]): Promise<number> {
  const db = createSupabaseAdmin();
  let saved = 0;
  // One alert's worth of calls at a time.
  for (let i = 0; i < jobs.length; i += TRANSLATED_LANGUAGES.length) {
    const batch = jobs.slice(i, i + TRANSLATED_LANGUAGES.length);
    const done = await Promise.allSettled(batch.map((j) => translateAlert(j.text, j.language)));
    const rows = batch.flatMap((j, k) => {
      const result = done[k];
      if (result.status === "rejected") {
        console.error(`Translating ${j.contentHash} into ${j.language}:`, result.reason);
        return [];
      }
      return [{ content_hash: j.contentHash, language: j.language, ...result.value }];
    });
    if (!rows.length) continue;
    const { error } = await db.from("alert_translations").upsert(rows);
    if (error) throw new Error(`saving translations: ${error.message}`);
    saved += rows.length;
  }
  return saved;
}

/**
 * A new English alert about an official source, in every language no watcher
 * got it in natively (`native`). Called right after the alert is saved.
 */
export function translateChange(change: { contentHash: string } & Text, native: Iterable<string>): Promise<number> {
  const skip = new Set(native);
  const { contentHash, title, summary } = change;
  return run(
    TRANSLATED_LANGUAGES.filter((l) => !skip.has(l)).map((language) => ({
      contentHash,
      language,
      text: { title, summary },
    })),
  );
}

/**
 * Catch-up: translates the latest English alerts about official sources that
 * still lack a language (a failed call, alerts from before translations).
 * At most `max` translations per call, so a cron run stays short.
 */
export async function translateRecentPublicAlerts(limit = 30, max = 44): Promise<{ missing: number; saved: number }> {
  const rows = await fetchPublicAlertRows();
  const alerts = pickPublicAlerts(rows, limit);
  const { data: translated, error } = await createSupabaseAdmin()
    .from("alert_translations")
    .select("content_hash, language")
    .in(
      "content_hash",
      alerts.map((a) => a.contentHash),
    );
  if (error) throw new Error(`reading translations: ${error.message}`);
  const missing = missingTranslations(rows, alerts, translated ?? [], TRANSLATED_LANGUAGES);
  const saved = await run(
    missing.slice(0, max).map(({ alert, language }) => ({
      contentHash: alert.contentHash,
      language: language as LanguageCode,
      text: { title: alert.title, summary: alert.summary },
    })),
  );
  return { missing: missing.length, saved };
}
