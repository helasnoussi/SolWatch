// Translates the latest English alerts about official sources into the other
// alert languages, for the dashboard block "Latest from official Solana
// sources". Resumable: what is already translated is skipped. Run once after
// creating the alert_translations table (supabase/009_alert_translations.sql);
// afterwards the pipeline and the daily cron keep it up to date.
//
//   npx tsx --conditions react-server --env-file=.env.local scripts/translate-public-alerts.mts
import { translateRecentPublicAlerts } from "@/lib/alert-translations";

const result = await translateRecentPublicAlerts(30, 1000);
console.log(result);
