import { proofPath } from "./solana/program";
import { SUGGESTED_SOURCES } from "./suggested-sources";

const PUBLIC_SOURCES = new Set<string>(SUGGESTED_SOURCES.map((s) => s.url));

/**
 * Only alerts about public sources are sold: the official pages SolWatch suggests
 * and its own demo page. A user's other watched pages never leave their dashboard.
 */
export function isPublicSource(url: string, origin: string) {
  return PUBLIC_SOURCES.has(url) || url === `${origin}/demo`;
}

export type FeedRow = {
  title: string;
  summary: string;
  severity: number;
  category: string;
  created_at: string;
  url_hash: string;
  content_hash: string;
  summary_hash: string;
  tx_signature: string | null;
  alert_pda: string | null;
  source: string;
};

/** Newest first rows in, paid feed out: public sources only, proven on-chain, each change once. */
export function buildFeed(rows: FeedRow[], origin: string, limit: number) {
  const seen = new Set<string>();
  const alerts = [];
  for (const row of rows) {
    const proof = proofPath(row);
    if (!proof || !isPublicSource(row.source, origin) || seen.has(row.content_hash)) continue;
    seen.add(row.content_hash);
    alerts.push({
      title: row.title,
      summary: row.summary,
      severity: row.severity,
      category: row.category,
      source: row.source,
      detected_at: row.created_at,
      hashes: { url: row.url_hash, content: row.content_hash, summary: row.summary_hash },
      onchain: {
        cluster: "devnet",
        alert_pda: row.alert_pda,
        tx_signature: row.tx_signature,
        verify_url: `${origin}${proof}`,
      },
    });
    if (alerts.length >= limit) break;
  }
  return alerts;
}

/** `?limit=` clamped to 1..50, default 10. */
export function parseLimit(raw: string | null) {
  return Math.min(Math.max(Number(raw) || 10, 1), 50);
}
