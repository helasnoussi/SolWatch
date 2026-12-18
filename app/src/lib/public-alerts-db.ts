import "server-only";
import { unstable_cache } from "next/cache";
import {
  applyTranslations,
  pickPublicAlerts,
  type AlertTranslation,
  type PublicAlert,
  type PublicAlertRow,
} from "./public-alerts";
import { OFFICIAL_SOURCES } from "./suggested-sources";
import { createSupabaseAdmin } from "./supabase/admin";

/** Recent proven alert rows about official sources, with the language each was written in. */
export async function fetchPublicAlertRows(): Promise<PublicAlertRow[]> {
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
}

// Cached 5 minutes and shared by /alerts and every dashboard, so page loads
// do not query the alerts of all users each time.
const loadRows = unstable_cache(fetchPublicAlertRows, ["public-alert-rows"], { revalidate: 300 });

/** The latest translations into one language, cached per language. */
const loadTranslations = unstable_cache(
  async (language: string): Promise<AlertTranslation[]> => {
    const { data, error } = await createSupabaseAdmin()
      .from("alert_translations")
      .select("content_hash, language, title, summary")
      .eq("language", language)
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw error;
    return data ?? [];
  },
  ["alert-translations"],
  { revalidate: 300 },
);

/**
 * The public alert list, in `preferred` where a version exists (written for a
 * watcher, else translated); null when the database is unavailable.
 */
export async function loadPublicAlerts(limit: number, preferred = "en"): Promise<PublicAlert[] | null> {
  try {
    const alerts = pickPublicAlerts(await loadRows(), limit, preferred);
    if (alerts.every((a) => a.language === preferred)) return alerts;
    // No translation yet (or the table is missing): the original text stays.
    const translations = await loadTranslations(preferred).catch((e: unknown) => {
      console.error("Alert translations unavailable:", e);
      return [];
    });
    return applyTranslations(alerts, translations, preferred);
  } catch (e) {
    console.error("Public alerts unavailable:", e);
    return null;
  }
}
