import { createHmac, timingSafeEqual } from "node:crypto";
import { after, NextResponse, type NextRequest } from "next/server";
import { checkWatch, type Watch } from "@/lib/pipeline";
import { createSupabaseAdmin } from "@/lib/supabase/admin";

export const maxDuration = 300;

type MonitorPageEvent = {
  type: string;
  data?: { monitorId?: string; url?: string; status?: string; diff?: { text?: string } | null }[];
  metadata?: { watchId?: string };
};

/** Firecrawl signs each webhook with HMAC-SHA256 of the raw body: `X-Firecrawl-Signature: sha256=<hex>`. */
function isSignedByFirecrawl(rawBody: string, header: string | null) {
  const secret = process.env.FIRECRAWL_WEBHOOK_SECRET;
  if (!secret || !header?.startsWith("sha256=")) return false;
  const received = Buffer.from(header.slice("sha256=".length), "hex");
  const expected = createHmac("sha256", secret).update(rawBody).digest();
  return received.length === expected.length && timingSafeEqual(received, expected);
}

/**
 * Firecrawl Monitor webhook. When a watched page changed, run the SolWatch
 * agent on it (Claude verdict, voice, on-chain proof) after acknowledging.
 */
export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  if (!isSignedByFirecrawl(rawBody, request.headers.get("x-firecrawl-signature"))) {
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
