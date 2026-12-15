"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { isLanguageCode } from "@/lib/languages";
import { SUGGESTED_SOURCES, pastedSource } from "@/lib/suggested-sources";
import { runWatchMonitor } from "@/lib/monitors";
import { attachMonitor as attachSharedMonitor, syncMonitor } from "@/lib/shared-monitors";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { createSupabaseServer } from "@/lib/supabase/server";
import { canAddWatch } from "@/lib/limits";
import { LINK_TTL_MS, botLink, hashLinkToken, newLinkToken } from "@/lib/telegram-personal";

async function hasRoomForWatch(supabase: Awaited<ReturnType<typeof createSupabaseServer>>, url: string) {
  const { data } = await supabase.from("watches").select("url");
  return canAddWatch((data ?? []).map((w) => w.url as string), url);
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
  const supabase = await createSupabaseServer();
  if (!(await hasRoomForWatch(supabase, url))) return;
  const { data: watch } = await supabase.from("watches").insert({ url, label }).select("id, url, label").single();
  if (watch) await attachMonitor(watch);
  revalidatePath("/dashboard");
}

/** One-click watch for a page from the curated list (only URLs from that list). */
export async function addSuggestedWatch(url: string) {
  const source = SUGGESTED_SOURCES.find((s) => s.url === url);
  if (!source) return;
  const supabase = await createSupabaseServer();
  if (!(await hasRoomForWatch(supabase, source.url))) return;
  const { data: watch } = await supabase
    .from("watches")
    .insert({ url: source.url, label: source.label })
    .select("id, url, label")
    .single();
  if (watch) await attachMonitor(watch);
  revalidatePath("/dashboard");
}

export async function toggleWatch(id: string, active: boolean) {
  const supabase = await createSupabaseServer();
  const { data: watch } = await supabase
    .from("watches")
    .update({ active })
    .eq("id", id)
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

/** Adds a watch on our own demo blog so a judge can trigger a change end to end. */
export async function watchDemoBlog(origin: string) {
  const supabase = await createSupabaseServer();
  if (!(await hasRoomForWatch(supabase, `${origin}/demo`))) return;
  const { data: watch } = await supabase
    .from("watches")
    .insert({ url: `${origin}/demo`, label: "Quillfern Finance blog (demo)" })
    .select("id, url, label")
    .single();
  if (watch) await attachMonitor(watch);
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

/** Publishes the next fictional announcement on the demo blog. */
export async function publishDemoPost() {
  const supabase = await createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;
  const admin = createSupabaseAdmin();
  const { count } = await admin.from("demo_posts").select("*", { count: "exact", head: true });
  const post = DEMO_POSTS[((count ?? 1) - 1) % DEMO_POSTS.length];
  await admin.from("demo_posts").insert(post);
  revalidatePath("/demo");
}

/**
 * Asks Firecrawl to run the page's monitor now (RLS: only the owner can read
 * the watch). The monitor is shared: a change alerts everyone watching the page.
 */
export async function runMonitorNow(id: string) {
  const supabase = await createSupabaseServer();
  const { data: watch } = await supabase
    .from("watches")
    .select("firecrawl_monitor_id")
    .eq("id", id)
    .maybeSingle();
  if (!watch?.firecrawl_monitor_id) return { ok: false, message: "Monitor unavailable." };
  try {
    await runWatchMonitor(watch.firecrawl_monitor_id);
    return { ok: true, message: "Monitor running on Firecrawl… an alert will appear here if the page changed." };
  } catch (e) {
    // Firecrawl answers 409 while a check is running and 429 past 3 manual runs per minute.
    const status = (e as { status?: number; statusCode?: number }).status ?? (e as { statusCode?: number }).statusCode;
    if (status === 409) return { ok: true, message: "A Firecrawl check is already running for this page… the alert will appear here." };
    if (status === 429) return { ok: false, message: "Firecrawl rate limit: wait a minute, or use Check now." };
    console.error("Run monitor failed:", e);
    return { ok: false, message: "Live analysis is paused for now. Existing alerts stay verifiable on-chain." };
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
