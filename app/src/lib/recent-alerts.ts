import "server-only";
import { createSupabaseAdmin } from "./supabase/admin";

export type RecentAlert = { title: string; published_on: string | null };

/** How far back an item counts as already reported. */
const RECENT_DAYS = 14;
const MAX_RECENT = 8;

/**
 * Items already reported for this page lately, each change once (any
 * language): shown to the agent so a page that brings an item back, or a
 * second diff of the same news, does not alert twice. Best effort: an empty
 * list on failure only loses that check.
 */
export async function recentAlertsFor(url: string): Promise<RecentAlert[]> {
  try {
    const since = new Date(Date.now() - RECENT_DAYS * 86_400_000).toISOString();
    const { data, error } = await createSupabaseAdmin()
      .from("alerts")
      .select("title, published_on, content_hash, watches!inner(url)")
      .eq("watches.url", url)
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw error;
    const seen = new Set<string>();
    const recent: RecentAlert[] = [];
    for (const row of data ?? []) {
      if (seen.has(row.content_hash as string)) continue;
      seen.add(row.content_hash as string);
      recent.push({ title: row.title as string, published_on: (row.published_on as string | null) ?? null });
      if (recent.length === MAX_RECENT) break;
    }
    return recent;
  } catch (e) {
    console.error("Recent alerts unavailable:", e);
    return [];
  }
}
