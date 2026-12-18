"use server";

import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { LANGUAGE_COOKIE, isLanguageCode } from "@/lib/languages";
import { SUGGESTED_SOURCES, pastedSource } from "@/lib/suggested-sources";
import { runWatchMonitor } from "@/lib/monitors";
import { attachMonitor as attachSharedMonitor, syncMonitor } from "@/lib/shared-monitors";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { createSupabaseServer } from "@/lib/supabase/server";
import { canAddWatch, watchRoom } from "@/lib/limits";
import type { DashboardTextKey } from "@/lib/i18n/dashboard";
import { takeManualAction } from "@/lib/quota";
import { LINK_TTL_MS, botLink, hashLinkToken, newLinkToken } from "@/lib/telegram-personal";

type Supabase = Awaited<ReturnType<typeof createSupabaseServer>>;

async function watchedUrls(supabase: Supabase) {
  const { data } = await supabase.from("watches").select("url");
  return (data ?? []).map((w) => w.url as string);
}

/**
 * The signed-in user's id when `url` fits their page limits, else null.
 * Guests (anonymous sign-in) cannot add pages of their own: see ownPagesAllowed.
 */
async function roomForWatch(supabase: Supabase, url: string): Promise<string | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  return canAddWatch(await watchedUrls(supabase), url, user.is_anonymous ?? false) ? user.id : null;
}

/**
 * Watches are written with the secret key only (no insert/update policy, see
 * supabase/007_guest_limits.sql), after the limits were checked here.
 */
async function insertWatch(userId: string, url: string, label: string) {
  const { data: watch } = await createSupabaseAdmin()
    .from("watches")
    .insert({ user_id: userId, url, label })
    .select("id, url, label")
    .single();
  if (watch) await attachMonitor(watch);
}

async function appUrl() {
  if (process.env.APP_URL) return process.env.APP_URL;
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
}

async function attachMonitor(watch: { id: string; url: string }) {
  await attachSharedMonitor(watch, await appUrl());
}

export async function addWatch(formData: FormData) {
  const pasted = String(formData.get("url") ?? "").trim();
  if (!/^https?:\/\/\S+$/i.test(pasted) || !URL.canParse(pasted)) return;
  const source = pastedSource(pasted);
  const url = source.url;
  const label = String(formData.get("label") ?? "").trim() || source.label;
  const userId = await roomForWatch(await createSupabaseServer(), url);
  if (!userId) return;
  await insertWatch(userId, url, label);
  revalidatePath("/dashboard");
}

/** One-click watch for a page from the curated list (only URLs from that list). */
export async function addSuggestedWatch(url: string) {
  const source = SUGGESTED_SOURCES.find((s) => s.url === url);
  if (!source) return;
  const userId = await roomForWatch(await createSupabaseServer(), source.url);
  if (!userId) return;
  await insertWatch(userId, source.url, source.label);
  revalidatePath("/dashboard");
}

export async function toggleWatch(id: string, active: boolean) {
  const supabase = await createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;
  // Secret key (no update policy): only the owner's own row, only `active`.
  const { data: watch } = await createSupabaseAdmin()
    .from("watches")
    .update({ active: Boolean(active) })
    .eq("id", id)
    .eq("user_id", user.id)
    .select("firecrawl_monitor_id")
    .maybeSingle();
  if (watch?.firecrawl_monitor_id) await syncMonitor(watch.firecrawl_monitor_id);
  revalidatePath("/dashboard");
}

export async function deleteWatch(id: string) {
  const supabase = await createSupabaseServer();
  const { data: watch } = await supabase
    .from("watches")
    .delete()
    .eq("id", id)
    .select("firecrawl_monitor_id")
    .maybeSingle();
  if (watch?.firecrawl_monitor_id) await syncMonitor(watch.firecrawl_monitor_id);
  revalidatePath("/dashboard");
}

/**
 * Adds a watch on our own demo blog so a judge can trigger a change end to end.
 * The address is worked out here, never taken from the browser: a client could
 * otherwise pass any site as `origin` and get a page of its own past the limits.
 */
export async function watchDemoBlog() {
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const supabase = await createSupabaseServer();
  // Open to guests too: the demo blog is how anyone tries SolWatch end to end.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;
  const urls = await watchedUrls(supabase);
  if (watchRoom(urls).full || urls.includes(`${origin}/demo`)) return;
  await insertWatch(user.id, `${origin}/demo`, "Quillfern Finance blog (demo)");
  revalidatePath("/dashboard");
}

const DEMO_POSTS = [
  {
    title: "Security notice: SOL/USDC lending pool paused",
    body: "We detected abnormal withdrawals from the Quillfern SOL/USDC lending pool at 14:02 UTC. Deposits and borrows on this pool are paused while we investigate. Other pools are not affected. Do not interact with contracts shared on social media; we will post a full report here.",
  },
  {
    title: "Governance vote QIP-12: lower borrow fees",
    body: "Proposal QIP-12 lowers borrow fees on Quillfern SOL markets from 0.30% to 0.18%. Voting opens today and closes in 72 hours. Stakers can vote from the governance page.",
  },
  {
    title: "New pool: jitoSOL / USDC liquidity incentives",
    body: "A new jitoSOL/USDC pool goes live on Quillfern on Monday with 50,000 USDC in liquidity rewards over four weeks. Rewards are distributed every epoch.",
  },
];

/** Publishes the next fictional announcement on the demo blog (counts as a manual action). */
/** `message` is a key of the dashboard text, shown in the user's language. */
export async function publishDemoPost(): Promise<{ ok: boolean; message: DashboardTextKey }> {
  const supabase = await createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "signInAgain" };
  if (!(await takeManualAction(user.id))) return { ok: false, message: "dailyLimit" };
  const admin = createSupabaseAdmin();
  const { count } = await admin.from("demo_posts").select("*", { count: "exact", head: true });
  const post = DEMO_POSTS[((count ?? 1) - 1) % DEMO_POSTS.length];
  await admin.from("demo_posts").insert(post);
  revalidatePath("/demo");
  return { ok: true, message: "demoPublished" };
}

/**
 * Asks Firecrawl to run the page's monitor now (RLS: only the owner can read
 * the watch). The monitor is shared: a change alerts everyone watching the page.
 */
export async function runMonitorNow(id: string): Promise<{ ok: boolean; message: DashboardTextKey }> {
  const supabase = await createSupabaseServer();
  const { data: watch } = await supabase
    .from("watches")
    .select("firecrawl_monitor_id")
    .eq("id", id)
    .maybeSingle();
  if (!watch?.firecrawl_monitor_id) return { ok: false, message: "monitorUnavailable" };
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !(await takeManualAction(user.id))) return { ok: false, message: "dailyLimit" };
  try {
    await runWatchMonitor(watch.firecrawl_monitor_id);
    return { ok: true, message: "monitorRunning" };
  } catch (e) {
    // Firecrawl answers 409 while a check is running and 429 past 3 manual runs per minute.
    const status = (e as { status?: number; statusCode?: number }).status ?? (e as { statusCode?: number }).statusCode;
    if (status === 409) return { ok: true, message: "monitorBusy" };
    if (status === 429) return { ok: false, message: "monitorRateLimit" };
    console.error("Run monitor failed:", e);
    return { ok: false, message: "paused" };
  }
}

export async function setLanguage(language: string) {
  if (!isLanguageCode(language)) return;
  const supabase = await createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;
  await supabase
    .from("profiles")
    .upsert({ user_id: user.id, language, updated_at: new Date().toISOString() });
  // Pages opened without the account (sign-in, privacy) follow the same language.
  (await cookies()).set(LANGUAGE_COOKIE, language, {
    path: "/",
    maxAge: 365 * 24 * 60 * 60,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
  revalidatePath("/dashboard");
}

/**
 * Starts linking Telegram: returns the bot link holding a one-time token
 * (valid 15 minutes). The account is linked once the user presses Start.
 */
export async function connectTelegram(): Promise<string | null> {
  const supabase = await createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const token = newLinkToken();
  const { error } = await createSupabaseAdmin()
    .from("telegram_links")
    .upsert({
      user_id: user.id,
      link_token_hash: hashLinkToken(token),
      link_expires_at: new Date(Date.now() + LINK_TTL_MS).toISOString(),
    });
  if (error) {
    console.error("Telegram link not created:", error.message);
    return null;
  }
  return botLink(token);
}

/** Whether the signed-in user has linked a Telegram chat (RLS: own row only). */
export async function telegramConnected(): Promise<boolean> {
  const supabase = await createSupabaseServer();
  const { data } = await supabase.from("telegram_links").select("chat_id").maybeSingle();
  return Boolean(data?.chat_id);
}

export async function disconnectTelegram() {
  const supabase = await createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;
  await createSupabaseAdmin().from("telegram_links").delete().eq("user_id", user.id);
  revalidatePath("/dashboard");
}

export async function signOut() {
  const supabase = await createSupabaseServer();
  await supabase.auth.signOut();
  redirect("/");
}
