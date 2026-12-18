import "server-only";
import { unstable_cache } from "next/cache";
import { pickPublicAlerts, type PublicAlert, type PublicAlertRow } from "./public-alerts";
import { OFFICIAL_SOURCES } from "./suggested-sources";
import { createSupabaseAdmin } from "./supabase/admin";

/**
 * Recent proven alert rows about official sources, with the language each was
 * written in. Cached 5 minutes and shared by /alerts and every dashboard, so
 * page loads do not query the alerts of all users each time.
 */
const loadRows = unstable_cache(
  async (): Promise<PublicAlertRow[]> => {
    const admin = createSupabaseAdmin();
    const { data, error } = await admin
      .from("alerts")
      .select(
        "user_id, title, summary, severity, category, created_at, published_on, content_hash, tx_signature, alert_pda, watches!inner(url)",
      )
      .in(
        "watches.url",
        OFFICIAL_SOURCES.map((s) => s.url),
      )
      .not("tx_signature", "is", null)
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw error;

    const userIds = [...new Set((data ?? []).map((r) => r.user_id as string))];
    const { data: profiles } = await admin.from("profiles").select("user_id, language").in("user_id", userIds);
    const languageOf = new Map((profiles ?? []).map((p) => [p.user_id as string, p.language as string]));

    return (data ?? []).map(({ user_id, watches, ...row }) => ({
      ...row,
      source: (watches as unknown as { url: string }).url,
      language: languageOf.get(user_id as string) ?? "en",
    }));
  },
  ["public-alert-rows"],
  { revalidate: 300 },
);

/** The public alert list, in `preferred` where a version exists; null when the database is unavailable. */
export async function loadPublicAlerts(limit: number, preferred = "en"): Promise<PublicAlert[] | null> {
  try {
    return pickPublicAlerts(await loadRows(), limit, preferred);
  } catch (e) {
    console.error("Public alerts unavailable:", e);
    return null;
  }
}
