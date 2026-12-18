// Translates the English sample alerts (copied into every new account) into
// the other alert languages, proves each translation on Solana and saves it
// next to the original. Resumable: translations already listed in
// src/lib/sample-alert-translations.json are skipped.
//
// Dry run (prints, writes nothing): npx tsx --conditions react-server --env-file=.env.local scripts/translate-samples.mts fr
// Real run:                         npx tsx --conditions react-server --env-file=.env.local scripts/translate-samples.mts --write
import { readFileSync, writeFileSync } from "node:fs";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod/v4";
import { LANGUAGES, type LanguageCode } from "@/lib/languages";
import { SAMPLE_ALERT_IDS } from "@/lib/sample-alerts";
import { sha256, toHex } from "@/lib/hash";
import { logAlertOnchain } from "@/lib/solana/agent";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import type { Category } from "@/lib/categories";

const OUT = new URL("../src/lib/sample-alert-translations.json", import.meta.url);
const write = process.argv.includes("--write");
const only = process.argv.slice(2).filter((a) => a in LANGUAGES) as LanguageCode[];
const targets = (only.length ? only : (Object.keys(LANGUAGES) as LanguageCode[])).filter((l) => l !== "en");

const Translation = z.object({ title: z.string(), summary: z.string() });
const claude = new Anthropic();

async function translate(title: string, summary: string, language: string) {
  const response = await claude.beta.messages.parse({
    // Showcase text every new account sees, in languages we cannot proofread: Sonnet, not Haiku.
    model: "claude-sonnet-5-5",
    max_tokens: 2000,
    output_config: { effort: "medium", format: betaZodOutputFormat(Translation) },
    system:
      `Translate a security/governance alert about a DeFi protocol into fluent, grammatical, native ${language}, as a native crypto journalist would write it. ` +
      "Keep names, tickers and identifiers exactly as they are (Quillfern Finance, QIP-12, SOL, USDC, jitoSOL). " +
      "Keep every fact and number. The summary is read aloud by a text-to-speech voice: write numbers the way the English does (in words when the English spells them out), in natural spoken style. " +
      "The title stays short, like a news headline.",
    messages: [{ role: "user", content: JSON.stringify({ title, summary }) }],
  });
  if (!response.parsed_output) throw new Error(`no translation (stop_reason: ${response.stop_reason})`);
  return response.parsed_output;
}

const fromHex = (hex: string) => new Uint8Array(Buffer.from(hex, "hex"));

const db = createSupabaseAdmin();
const { data: originals, error } = await db.from("alerts").select("*").in("id", SAMPLE_ALERT_IDS);
if (error || !originals?.length) throw new Error(`samples not found: ${error?.message}`);
// Same order as SAMPLE_ALERT_IDS.
originals.sort((a, b) => SAMPLE_ALERT_IDS.indexOf(a.id) - SAMPLE_ALERT_IDS.indexOf(b.id));

const done: Partial<Record<LanguageCode, string[]>> = JSON.parse(readFileSync(OUT, "utf8"));

for (const language of targets) {
  if (done[language]?.length === originals.length) {
    console.log(`${language}: already done`);
    continue;
  }
  const ids: string[] = [];
  for (const original of originals) {
    const t = await translate(original.title, original.summary, LANGUAGES[language]);
    console.log(`\n[${language}] ${t.title}\n${t.summary}`);
    if (!write) continue;

    const summaryHash = sha256(t.summary);
    const proof = await logAlertOnchain({
      urlHash: fromHex(original.url_hash),
      contentHash: fromHex(original.content_hash),
      summaryHash,
      severity: original.severity,
      category: original.category as Category,
    });
    const id = crypto.randomUUID();
    const { error: insertError } = await db.from("alerts").insert({
      id,
      user_id: original.user_id,
      watch_id: original.watch_id,
      title: t.title,
      summary: t.summary,
      severity: original.severity,
      category: original.category,
      published_on: original.published_on,
      diff: original.diff,
      url_hash: original.url_hash,
      content_hash: original.content_hash,
      summary_hash: toHex(summaryHash),
      audio_path: null,
      tx_signature: proof.signature,
      errors: [],
      created_at: original.created_at,
    });
    if (insertError) throw new Error(`saving ${language} translation: ${insertError.message}`);
    console.log(`  saved ${id}, proof ${proof.signature}`);
    ids.push(id);
  }
  if (write) {
    done[language] = ids;
    writeFileSync(OUT, `${JSON.stringify(done, null, 2)}\n`);
  }
}
