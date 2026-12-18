// Translates the dashboard interface (src/lib/i18n/dashboard.ts, English) into
// the other alert languages and saves src/lib/i18n/dashboard-text.json.
// Only keys missing from the JSON are translated; --force redoes them all.
// Run again after adding or changing English text (delete the changed keys
// from the JSON first, or use --force).
//
//   npx tsx --conditions react-server --env-file=.env.local scripts/translate-dashboard-text.mts [fr es …] [--force]
import { readFileSync, writeFileSync } from "node:fs";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod/v4";
import { DASHBOARD_TEXT, type DashboardTextKey } from "@/lib/i18n/dashboard";
import { placeholders } from "@/lib/i18n/fill";
import { LANGUAGES, type LanguageCode } from "@/lib/languages";

const OUT = new URL("../src/lib/i18n/dashboard-text.json", import.meta.url);
const force = process.argv.includes("--force");
const only = process.argv.slice(2).filter((a) => a in LANGUAGES) as LanguageCode[];
const targets = (only.length ? only : (Object.keys(LANGUAGES) as LanguageCode[])).filter((l) => l !== "en");

const saved: Record<string, Record<string, string>> = JSON.parse(readFileSync(OUT, "utf8"));
const claude = new Anthropic();

for (const language of targets) {
  const have = force ? {} : (saved[language] ?? {});
  const keys = (Object.keys(DASHBOARD_TEXT) as DashboardTextKey[]).filter((k) => !(k in have));
  if (!keys.length) {
    console.log(`${language}: up to date`);
    continue;
  }
  const source = Object.fromEntries(keys.map((k) => [k, DASHBOARD_TEXT[k]]));
  // A list, not an object with one property per key: that grammar is too large for structured outputs.
  const schema = z.object({ items: z.array(z.object({ key: z.string(), text: z.string() })) });
  const response = await claude.beta.messages.parse({
    model: "claude-sonnet-5-5",
    max_tokens: 16000,
    output_config: { effort: "medium", format: betaZodOutputFormat(schema) },
    system:
      `Translate the interface text of SolWatch, a web app that watches Solana protocol pages and sends proven alerts, into natural, native ${LANGUAGES[language]}, as a native product writer would. ` +
      "Short labels stay short (buttons, badges, headings). Address the user the way well-known consumer apps do in that language, and consistently across all strings. " +
      "Keep exactly as they are: placeholders in braces such as {n} or {registry}, the names SolWatch, Solana, Telegram, Telegram Web, Firecrawl, Firecrawl Monitor, ElevenAgents, devnet, webhook, and the symbols ✓ ▶ → ↗ + · @ …. " +
      "Keys are context: severity1-3 are alert severity badges, category* are alert categories, kind* describe a kind of source, status* are a page's last check result shown after 'Last check', voice* belong to a voice assistant. " +
      "Return one item per key, with the same keys.",
    messages: [{ role: "user", content: JSON.stringify(source, null, 2) }],
  });
  const parsed = response.parsed_output;
  if (!parsed) throw new Error(`${language}: no translation (stop_reason: ${response.stop_reason})`);

  const out = Object.fromEntries(parsed.items.map((i) => [i.key, i.text]));
  const kept: Record<string, string> = {};
  for (const k of keys) {
    const text = out[k]?.trim();
    if (!text || placeholders(text).join() !== placeholders(DASHBOARD_TEXT[k]).join()) {
      console.warn(`${language}.${k}: missing or placeholders changed, left in English: ${text}`);
      continue;
    }
    kept[k] = text;
  }
  saved[language] = { ...have, ...kept };
  writeFileSync(OUT, `${JSON.stringify(saved, null, 2)}\n`);
  console.log(`${language}: ${Object.keys(kept).length}/${keys.length} keys`);
}
