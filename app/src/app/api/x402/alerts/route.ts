import { NextResponse, type NextRequest } from "next/server";
import { HTTPFacilitatorClient } from "@x402/core/server";
import { withX402, x402ResourceServer } from "@x402/next";
import { ExactSvmScheme } from "@x402/svm/exact/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { buildFeed, parseLimit, type FeedRow } from "@/lib/x402-feed";

export const dynamic = "force-dynamic";

/** CAIP-2 id of Solana devnet. */
const SOLANA_DEVNET = "solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1";
/** Price per call, settled in devnet USDC. */
const PRICE = "$0.001";
/** Receives the payments. Defaults to the agent wallet that signs the proofs. */
// The program upgrade authority (a Ledger): unlike the agent key, it does
// not change when the agent key is rotated, and payments never sit in a hot key.
const PAY_TO = process.env.X402_PAY_TO ?? "411AgiS53yvfdDRQSRLuu84N76nbftm44KmXkmiRmjvF";

const server = new x402ResourceServer(
  new HTTPFacilitatorClient({ url: process.env.X402_FACILITATOR_URL ?? "https://x402.org/facilitator" }),
).register(SOLANA_DEVNET, new ExactSvmScheme());

async function handler(request: NextRequest): Promise<NextResponse<unknown>> {
  const origin = request.nextUrl.origin;
  const limit = parseLimit(request.nextUrl.searchParams.get("limit"));

  const { data, error } = await createSupabaseAdmin()
    .from("alerts")
    .select(
      "title, summary, severity, category, created_at, url_hash, content_hash, summary_hash, tx_signature, alert_pda, watches!inner(url)",
    )
    .not("tx_signature", "is", null)
    .order("created_at", { ascending: false })
    .limit(500);

  if (error) return NextResponse.json({ error: "Feed unavailable" }, { status: 503 });

  const rows: FeedRow[] = (data ?? []).map((row) => ({
    ...row,
    source: (row.watches as unknown as { url: string }).url,
  }));
  const alerts = buildFeed(rows, origin, limit);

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
