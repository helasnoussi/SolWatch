import "server-only";
import { createClient } from "@supabase/supabase-js";

/** Bypasses RLS. Only for the agent (cron) and trusted server code. */
export function createSupabaseAdmin() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
