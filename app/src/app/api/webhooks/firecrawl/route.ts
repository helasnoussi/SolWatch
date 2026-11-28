import { after, NextResponse, type NextRequest } from "next/server";
import { checkWatch, type Watch } from "@/lib/pipeline";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { isSignedByFirecrawl } from "@/lib/webhook-signature";

export const maxDuration = 300;

type MonitorPageEvent = {
  type: string;
  data?: { monitorId?: string; url?: string; status?: string; diff?: { text?: string } | null }[];
  metadata?: { watchId?: string };
};

/**
 * Firecrawl Monitor webhook. When a watched page changed, run the SolWatch
 * agent on it (Claude verdict, voice, on-chain proof) after acknowledging.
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

  const { data: watch } = await createSupabaseAdmin()
    .from("watches")
    .select("id, user_id, url, label, last_content_hash, active")
    .eq("firecrawl_monitor_id", monitorId)
    .maybeSingle();
  if (!watch?.active) return NextResponse.json({ ok: true, ignored: true });

  // Answer Firecrawl right away, then run the agent on the diff Firecrawl
  // already computed (no second scrape). Without a diff, scrape as usual.
  const diff = page.diff?.text?.trim() || undefined;
  after(() => checkWatch(watch as Watch, diff));
  return NextResponse.json({ ok: true, queued: watch.id });
}
