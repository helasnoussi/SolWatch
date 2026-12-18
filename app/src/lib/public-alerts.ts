import { proofPath } from "./solana/program";
import { formatPublished, isOlderPost } from "./published";
import { OFFICIAL_SOURCES as SOURCES } from "./suggested-sources";

/** Official pages, current and retired; the fictional demo blog is left out. */
const OFFICIAL_SOURCES = new Map<string, string>(SOURCES.map((s) => [s.url, s.label]));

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
  /** Same change, same hash: lets a dashboard skip alerts the user already has. */
  contentHash: string;
  /** Set when the text is a translation: language of the proven original. */
  translatedFrom?: string;
};

/** A change's title and summary translated into one language (not proven on-chain). */
export type AlertTranslation = { content_hash: string; language: string; title: string; summary: string };

/**
 * Pure: newest-first alert rows in, the public list out. Only changes on
 * official sources with an on-chain proof, each change once (in the preferred
 * language when a watcher reads it, else English when one does), never
 * anything about who watches what.
 */
export function pickPublicAlerts(rows: PublicAlertRow[], limit: number, preferred = "en"): PublicAlert[] {
  const rank = (row: PublicAlertRow) => (row.language === preferred ? 2 : row.language === "en" ? 1 : 0);
  const byChange = new Map<string, PublicAlertRow>();
  for (const row of rows) {
    if (!OFFICIAL_SOURCES.has(row.source) || !proofPath(row)) continue;
    const kept = byChange.get(row.content_hash);
    if (!kept || rank(row) > rank(kept)) byChange.set(row.content_hash, row);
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
      contentHash: row.content_hash,
    }));
}

/**
 * Pure: shows each alert in `language` where no watcher got it natively but
 * SolWatch has a translation. The proof link still points to the original.
 */
export function applyTranslations(alerts: PublicAlert[], translations: AlertTranslation[], language: string): PublicAlert[] {
  const byChange = new Map(translations.filter((t) => t.language === language).map((t) => [t.content_hash, t]));
  return alerts.map((a) => {
    const t = a.language === language ? undefined : byChange.get(a.contentHash);
    return t ? { ...a, title: t.title, summary: t.summary, language, translatedFrom: a.language } : a;
  });
}

/**
 * Pure: the (English alert, language) pairs still to translate. Older posts
 * are skipped (never shown on dashboards), and so are languages a watcher
 * already got natively or that were translated before.
 */
export function missingTranslations(
  rows: PublicAlertRow[],
  alerts: PublicAlert[],
  translated: Pick<AlertTranslation, "content_hash" | "language">[],
  languages: string[],
): { alert: PublicAlert; language: string }[] {
  const have = new Set([
    ...rows.map((r) => `${r.content_hash}:${r.language}`),
    ...translated.map((t) => `${t.content_hash}:${t.language}`),
  ]);
  return alerts
    .filter((a) => a.language === "en" && !a.published?.older)
    .flatMap((alert) =>
      languages.filter((l) => !have.has(`${alert.contentHash}:${l}`)).map((language) => ({ alert, language })),
    );
}

/** True when an alert about this page may be shown to anyone. */
export const isOfficialSource = (url: string) => OFFICIAL_SOURCES.has(url);
