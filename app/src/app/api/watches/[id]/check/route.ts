import { NextResponse } from "next/server";
import { checkWatch, type Watch } from "@/lib/pipeline";
import { createSupabaseServer } from "@/lib/supabase/server";

export const maxDuration = 120;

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
    .select("id, user_id, url, label, last_content_hash")
    .eq("id", id)
    .maybeSingle();
  if (!watch) return NextResponse.json({ error: "not found" }, { status: 404 });

  return NextResponse.json(await checkWatch(watch as Watch));
}
