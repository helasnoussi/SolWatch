import { NextResponse, type NextRequest } from "next/server";
import { HTTPFacilitatorClient } from "@x402/core/server";
import { withX402, x402ResourceServer } from "@x402/next";
import { ExactSvmScheme } from "@x402/svm/exact/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { SUGGESTED_SOURCES } from "@/lib/suggested-sources";

export const dynamic = "force-dynamic";

/** CAIP-2 id of Solana devnet. */
const SOLANA_DEVNET = "solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1";
/** Price per call, settled in devnet USDC. */
const PRICE = "$0.001";
/** Receives the payments. Defaults to the agent wallet that signs the proofs. */
const PAY_TO = process.env.X402_PAY_TO ?? "B7ZDvZfrBsX4iMt7fzVYjESie2zd6VB21iG8ohTAwo8K";

const server = new x402ResourceServer(
  new HTTPFacilitatorClient({ url: process.env.X402_FACILITATOR_URL ?? "https://x402.org/facilitator" }),
).register(SOLANA_DEVNET, new ExactSvmScheme());

const PUBLIC_SOURCES = new Set<string>(SUGGESTED_SOURCES.map((s) => s.url));

/**
 * Only alerts about public sources are sold: the official pages SolWatch suggests
 * and its own demo page. A user's other watched pages never leave their dashboard.
 */
function isPublicSource(url: string, origin: string) {
  return PUBLIC_SOURCES.has(url) || url === `${origin}/demo`;
}

async function handler(request: NextRequest): Promise<NextResponse<unknown>> {
  const origin = request.nextUrl.origin;
  const limit = Math.min(Math.max(Number(request.nextUrl.searchParams.get("limit")) || 10, 1), 50);

  const { data, error } = await createSupabaseAdmin()
    .from("alerts")
    .select(
      "title, summary, severity, category, created_at, url_hash, content_hash, summary_hash, tx_signature, alert_pda, watches!inner(url)",
    )
    .not("alert_pda", "is", null)
    .order("created_at", { ascending: false })
    .limit(500);

  if (error) return NextResponse.json({ error: "Feed unavailable" }, { status: 503 });

  // Several users can watch the same page; serve each verified change once.
  const seen = new Set<string>();
  const alerts = [];
  for (const row of data ?? []) {
    const source = (row.watches as unknown as { url: string }).url;
    if (!isPublicSource(source, origin) || seen.has(row.content_hash)) continue;
    seen.add(row.content_hash);
    alerts.push({
      title: row.title,
      summary: row.summary,
      severity: row.severity,
      category: row.category,
      source,
      detected_at: row.created_at,
      hashes: { url: row.url_hash, content: row.content_hash, summary: row.summary_hash },
      onchain: {
        cluster: "devnet",
        alert_pda: row.alert_pda,
        tx_signature: row.tx_signature,
        verify_url: `${origin}/proof/${row.alert_pda}`,
      },
    });
    if (alerts.length >= limit) break;
  }

  return NextResponse.json({ alerts, price_per_call: PRICE, network: SOLANA_DEVNET });
}

export const GET = withX402(
  handler,
  {
    accepts: [{ scheme: "exact", price: PRICE, network: SOLANA_DEVNET, payTo: PAY_TO }],
    description: "SolWatch verified alert feed: AI-summarised Solana protocol announcements, each anchored on-chain",
    mimeType: "application/json",
  },
  server,
);
