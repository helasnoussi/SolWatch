import { proofPath } from "./solana/program";
import { formatPublished, isOlderPost } from "./published";
import { SUGGESTED_SOURCES } from "./suggested-sources";

/** The official pages SolWatch suggests; the fictional demo blog is left out. */
const OFFICIAL_SOURCES = new Map<string, string>(SUGGESTED_SOURCES.map((s) => [s.url, s.label]));

export type PublicAlertRow = {
  title: string;
  summary: string;
  severity: number;
  category: string;
  created_at: string;
  published_on?: string | null;
  content_hash: string;
  tx_signature: string | null;
  alert_pda: string | null;
  source: string;
  /** Language of the watcher the row was written for. */
  language: string;
};

export type PublicAlert = {
  title: string;
  summary: string;
  severity: number;
  category: string;
  detectedAt: string;
  /** Set when the page dates the item: "Oct 1, 2026". */
  published: { on: string; older: boolean } | null;
  source: { url: string; label: string };
  proof: string;
  language: string;
};

/**
 * Pure: newest-first alert rows in, the public list out. Only changes on
 * official sources with an on-chain proof, each change once (in English when
 * one watcher reads English), never anything about who watches what.
 */
export function pickPublicAlerts(rows: PublicAlertRow[], limit: number): PublicAlert[] {
  const byChange = new Map<string, PublicAlertRow>();
  for (const row of rows) {
    if (!OFFICIAL_SOURCES.has(row.source) || !proofPath(row)) continue;
    const kept = byChange.get(row.content_hash);
    if (!kept || (kept.language !== "en" && row.language === "en")) byChange.set(row.content_hash, row);
  }
  return [...byChange.values()]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, limit)
    .map((row) => ({
      title: row.title,
      summary: row.summary,
      severity: row.severity,
      category: row.category,
      detectedAt: row.created_at,
      published: row.published_on
        ? { on: formatPublished(row.published_on), older: isOlderPost(row.published_on, row.created_at) }
        : null,
      source: { url: row.source, label: OFFICIAL_SOURCES.get(row.source)! },
      proof: proofPath(row)!,
      language: row.language,
    }));
}

/** True when an alert about this page may be shown to anyone. */
export const isOfficialSource = (url: string) => OFFICIAL_SOURCES.has(url);
