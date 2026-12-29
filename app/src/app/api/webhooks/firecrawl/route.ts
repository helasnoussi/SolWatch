import { after, NextResponse, type NextRequest } from "next/server";
import { checkUrl, type Watch } from "@/lib/pipeline";
import { groupByUrl } from "@/lib/watch-groups";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { isSignedByFirecrawl } from "@/lib/webhook-signature";

export const maxDuration = 300;

type MonitorPageEvent = {
  type: string;
  data?: { monitorId?: string; url?: string; status?: string; diff?: { text?: string } | null }[];
};

/**
 * Firecrawl Monitor webhook. When a watched page changed, run the SolWatch
 * agent on it for every active watch sharing that monitor (one verdict and
 * proof per language) after acknowledging.
 */
export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  if (!isSignedByFirecrawl(rawBody, request.headers.get("x-firecrawl-signature"), process.env.FIRECRAWL_WEBHOOK_SECRET)) {
    return NextResponse.json({ error: "invalid signature" }, { status: 401 });
  }

  const event = JSON.parse(rawBody) as MonitorPageEvent;
  const page = event.type === "monitor.page" ? event.data?.find((p) => p.status === "changed") : undefined;
  const monitorId = page?.monitorId;
  if (!page || !monitorId) return NextResponse.json({ ok: true, ignored: true });

  const { data: watches } = await createSupabaseAdmin()
    .from("watches")
    .select("id, user_id, url, label, last_content_hash, last_status")
    .eq("firecrawl_monitor_id", monitorId)
    .eq("active", true);
  if (!watches?.length) return NextResponse.json({ ok: true, ignored: true });

  // Answer Firecrawl right away, then run the agent on the diff Firecrawl
  // already computed (no second scrape). Without a diff, scrape as usual.
  const diff = page.diff?.text?.trim() || undefined;
  after(async () => {
    // One group per URL in practice; grouping guards against a stale shared id.
    for (const group of groupByUrl(watches as Watch[])) await checkUrl(group, diff);
  });
  return NextResponse.json({ ok: true, queued: watches.length });
}
