import { NextResponse, type NextRequest } from "next/server";
import { API_SOURCE_URLS } from "@/lib/api-sources";
import { checkUrl, type Watch } from "@/lib/pipeline";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { groupByUrl } from "@/lib/watch-groups";

export const maxDuration = 120;

/**
 * Frequent check of the sources read through a free API (Solana status page,
 * feature gate schedule, validator client releases), called every 10 minutes by an external cron service
 * (cron-job.org; Vercel Hobby crons run once a day and GitHub's schedule ran
 * far less often than asked). Free when nothing changed: one request
 * per source, no Firecrawl, no Claude.
 */
export async function GET(request: NextRequest) {
  if (request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { data: watches, error } = await createSupabaseAdmin()
    .from("watches")
    .select("id, user_id, url, label, last_content_hash, last_checked_at")
    .in("url", API_SOURCE_URLS)
    .eq("active", true);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const sources: Record<string, { watchers: number; statuses: string[] }> = {};
  for (const group of groupByUrl((watches ?? []) as Watch[])) {
    const results = await checkUrl(group);
    sources[group[0].url] = { watchers: group.length, statuses: [...new Set([...results.values()].map((r) => r.status))] };
  }
  return NextResponse.json({ watchers: watches?.length ?? 0, sources });
}
