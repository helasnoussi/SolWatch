import { NextResponse } from "next/server";
import { checkUrl, type Watch } from "@/lib/pipeline";
import { DAILY_LIMIT_MESSAGE, takeManualAction } from "@/lib/quota";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { createSupabaseServer } from "@/lib/supabase/server";

export const maxDuration = 120;

const COOLDOWN_MS = 15_000;

/**
 * "Check now" button on a watch owned by the signed-in user. The page is
 * scraped once for everyone watching it, so their snapshots stay in step
 * with the shared Firecrawl change tracking.
 */
export async function POST(_request: Request, ctx: RouteContext<"/api/watches/[id]/check">) {
  const { id } = await ctx.params;
  const supabase = await createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  // RLS only returns the row if it belongs to this user.
  const { data: watch } = await supabase
    .from("watches")
    .select("id, user_id, url, label, last_content_hash, last_checked_at, last_status")
    .eq("id", id)
    .maybeSingle();
  if (!watch) return NextResponse.json({ error: "not found" }, { status: 404 });

  // Each check spends scraping, AI and voice credits: one every 15 seconds per page.
  if (watch.last_checked_at && Date.now() - Date.parse(watch.last_checked_at) < COOLDOWN_MS) {
    return NextResponse.json(
      { status: "error", error: "Please wait a few seconds between two checks of the same page.", code: "checkCooldown" },
      { status: 429 },
    );
  }

  // And at most MAX_MANUAL_ACTIONS manual checks per account per day.
  if (!(await takeManualAction(user.id))) {
    return NextResponse.json({ status: "error", error: DAILY_LIMIT_MESSAGE, code: "dailyLimit" }, { status: 429 });
  }

  // Admin read: the other watchers' rows are not visible to this user.
  const { data: others } = await createSupabaseAdmin()
    .from("watches")
    .select("id, user_id, url, label, last_content_hash, last_checked_at, last_status")
    .eq("url", watch.url)
    .eq("active", true)
    .neq("id", watch.id);
  const results = await checkUrl([watch as Watch, ...((others ?? []) as Watch[])]);
  return NextResponse.json(results.get(watch.id));
}
