import { NextResponse, type NextRequest } from "next/server";
import { checkWatch, type Watch } from "@/lib/pipeline";
import { createSupabaseAdmin } from "@/lib/supabase/admin";

export const maxDuration = 300;

/** Scheduled agent run over every active watch (Vercel Cron sends the bearer secret). */
export async function GET(request: NextRequest) {
  if (request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { data: watches, error } = await createSupabaseAdmin()
    .from("watches")
    .select("id, user_id, url, label, last_content_hash")
    .eq("active", true)
    .order("last_checked_at", { ascending: true, nullsFirst: true });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Sequential on purpose: each on-chain alert takes the next registry index.
  const results = [];
  for (const watch of (watches ?? []) as Watch[]) {
    results.push({ id: watch.id, ...(await checkWatch(watch)) });
  }
  return NextResponse.json({ checked: results.length, results });
}
