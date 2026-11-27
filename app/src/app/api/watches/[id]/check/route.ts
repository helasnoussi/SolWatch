import { NextResponse } from "next/server";
import { checkWatch, type Watch } from "@/lib/pipeline";
import { createSupabaseServer } from "@/lib/supabase/server";

export const maxDuration = 120;

const COOLDOWN_MS = 15_000;

/** "Check now" button: runs the agent on one watch owned by the signed-in user. */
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
    .select("id, user_id, url, label, last_content_hash, last_checked_at")
    .eq("id", id)
    .maybeSingle();
  if (!watch) return NextResponse.json({ error: "not found" }, { status: 404 });

  // Each check spends scraping, AI and voice credits: one every 15 seconds per page.
  if (watch.last_checked_at && Date.now() - Date.parse(watch.last_checked_at) < COOLDOWN_MS) {
    return NextResponse.json(
      { status: "error", error: "Please wait a few seconds between two checks of the same page." },
      { status: 429 },
    );
  }

  return NextResponse.json(await checkWatch(watch as Watch));
}
