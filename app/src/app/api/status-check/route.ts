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
    .select("id, user_id, url, label, last_content_hash, last_checked_at, last_status")
    .in("url", API_SOURCE_URLS)
    .eq("active", true);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Each source is a different API and its own snapshot: read them all at
  // once, so the call stays well under the cron service's 30 s timeout.
  const groups = groupByUrl((watches ?? []) as Watch[]);
  // One source failing does not hide the others.
  const checked = await Promise.allSettled(groups.map((group) => checkUrl(group)));
  const sources = Object.fromEntries(
    groups.map((group, i) => {
      const result = checked[i];
      const statuses =
        result.status === "fulfilled"
          ? [...new Set([...result.value.values()].map((r) => r.status))]
          : [`error: ${String(result.reason).slice(0, 200)}`];
      return [group[0].url, { watchers: group.length, statuses }];
    }),
  );
  return NextResponse.json({ watchers: watches?.length ?? 0, sources });
}
