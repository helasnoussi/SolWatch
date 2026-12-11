import { NextResponse, type NextRequest } from "next/server";
import { NETWORK_STATUS_URL } from "@/lib/network-status";
import { checkUrl, type Watch } from "@/lib/pipeline";
import { createSupabaseAdmin } from "@/lib/supabase/admin";

export const maxDuration = 120;

/**
 * Frequent check of Solana's status page, called every 10 minutes by a GitHub
 * Actions schedule (Vercel Hobby crons run once a day). Free when nothing
 * changed: one request to the status API, no Firecrawl, no Claude.
 */
export async function GET(request: NextRequest) {
  if (request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { data: watches, error } = await createSupabaseAdmin()
    .from("watches")
    .select("id, user_id, url, label, last_content_hash, last_checked_at")
    .eq("url", NETWORK_STATUS_URL)
    .eq("active", true);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!watches?.length) return NextResponse.json({ watchers: 0 });

  const results = await checkUrl(watches as Watch[]);
  const statuses = [...results.values()].map((r) => r.status);
  return NextResponse.json({ watchers: watches.length, statuses: [...new Set(statuses)] });
}
