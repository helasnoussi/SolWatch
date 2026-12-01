"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { isLanguageCode } from "@/lib/languages";
import { SUGGESTED_SOURCES } from "@/lib/suggested-sources";
import {
  createWatchMonitor,
  deleteWatchMonitor,
  MAX_LIVE_MONITORS,
  runWatchMonitor,
  setWatchMonitorActive,
} from "@/lib/monitors";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { createSupabaseServer } from "@/lib/supabase/server";

/** Each check spends API credits, so keep the number of pages per user small. */
const MAX_WATCHES = 5;

async function hasRoomForWatch(supabase: Awaited<ReturnType<typeof createSupabaseServer>>) {
  const { count } = await supabase.from("watches").select("*", { count: "exact", head: true });
  return (count ?? 0) < MAX_WATCHES;
}

async function appUrl() {
  if (process.env.APP_URL) return process.env.APP_URL;
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
}

/**
 * Best effort: attach a Firecrawl Monitor so the page is re-checked on a
 * schedule and changes arrive by webhook. The watch still works without it
 * ("Check now" and the daily cron).
 */
async function attachMonitor(watch: { id: string; url: string; label: string }) {
  try {
    const admin = createSupabaseAdmin();
    const { count } = await admin
      .from("watches")
      .select("*", { count: "exact", head: true })
      .not("firecrawl_monitor_id", "is", null);
    if ((count ?? 0) >= MAX_LIVE_MONITORS) return;
    const monitorId = await createWatchMonitor(watch, await appUrl());
    await admin.from("watches").update({ firecrawl_monitor_id: monitorId }).eq("id", watch.id);
  } catch (e) {
    console.error("Firecrawl monitor not created:", e);
  }
}

export async function addWatch(formData: FormData) {
  const url = String(formData.get("url") ?? "").trim();
  const label = String(formData.get("label") ?? "").trim() || new URL(url).hostname;
  if (!/^https?:\/\//i.test(url)) return;
  const supabase = await createSupabaseServer();
  if (!(await hasRoomForWatch(supabase))) return;
  const { data: watch } = await supabase.from("watches").insert({ url, label }).select("id, url, label").single();
  if (watch) await attachMonitor(watch);
  revalidatePath("/dashboard");
}

/** One-click watch for a page from the curated list (only URLs from that list). */
export async function addSuggestedWatch(url: string) {
  const source = SUGGESTED_SOURCES.find((s) => s.url === url);
  if (!source) return;
  const supabase = await createSupabaseServer();
  if (!(await hasRoomForWatch(supabase))) return;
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
  if (watch?.firecrawl_monitor_id) {
    await setWatchMonitorActive(watch.firecrawl_monitor_id, active).catch((e) =>
      console.error("Firecrawl monitor not updated:", e),
    );
  }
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
  if (watch?.firecrawl_monitor_id) {
    await deleteWatchMonitor(watch.firecrawl_monitor_id).catch((e) =>
      console.error("Firecrawl monitor not deleted:", e),
    );
  }
  revalidatePath("/dashboard");
}

/** Adds a watch on our own demo blog so a judge can trigger a change end to end. */
export async function watchDemoBlog(origin: string) {
  const supabase = await createSupabaseServer();
  if (!(await hasRoomForWatch(supabase))) return;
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

/** Asks Firecrawl to run the page's monitor now (RLS: only the owner can read the watch). */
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

export async function signOut() {
  const supabase = await createSupabaseServer();
  await supabase.auth.signOut();
  redirect("/");
}
