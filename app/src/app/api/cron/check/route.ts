import { NextResponse, type NextRequest } from "next/server";
import { translateRecentPublicAlerts } from "@/lib/alert-translations";
import { checkUrl, type Watch } from "@/lib/pipeline";
import { reconcileMonitors } from "@/lib/shared-monitors";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { groupByUrl } from "@/lib/watch-groups";

export const maxDuration = 300;

/** Scheduled agent run: each watched URL once, for everyone watching it (Vercel Cron sends the bearer secret). */
export async function GET(request: NextRequest) {
  if (request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const monitors = await reconcileMonitors().catch((e: unknown) => ({ error: String(e) }));

  const { data: watches, error } = await createSupabaseAdmin()
    .from("watches")
    .select("id, user_id, url, label, last_content_hash, last_checked_at")
    .eq("active", true)
    .order("last_checked_at", { ascending: true, nullsFirst: true });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const groups = groupByUrl((watches ?? []) as Watch[]);
  const results = [];
  for (const group of groups) {
    const byWatch = await checkUrl(group);
    results.push(...group.map((w) => ({ id: w.id, ...byWatch.get(w.id) })));
  }
  // Translations that failed right after an alert are made here.
  const translations = await translateRecentPublicAlerts().catch((e: unknown) => ({ error: String(e) }));
  return NextResponse.json({ urls: groups.length, checked: results.length, monitors, translations, results });
}
