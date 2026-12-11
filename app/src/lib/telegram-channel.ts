import { CATEGORY_LABELS, SEVERITY_LABELS, type Category } from "./categories";
import { isOlderPost } from "./published";
import { SUGGESTED_SOURCES } from "./suggested-sources";

/** Pages whose alerts go to the public channel: current official sources only. */
const CHANNEL_SOURCES = new Map<string, string>(SUGGESTED_SOURCES.map((s) => [s.url, s.label]));

export type ChannelAlert = {
  url: string;
  /** Language code of the verdict; the channel is in English. */
  language: string;
  title: string;
  summary: string;
  severity: number;
  category: string;
  publishedOn: string | null;
  detectedAt: string;
  /** Path of the public proof page, e.g. /proof/<signature>. */
  proof: string | null;
};

/**
 * Pure: whether an alert goes to the public channel. English verdicts on
 * current official sources, with an on-chain proof, about a recent item:
 * never a user's own page, the demo blog, or an old post seen again.
 */
export function isChannelAlert(a: ChannelAlert): boolean {
  return (
    a.language === "en" && CHANNEL_SOURCES.has(a.url) && a.proof !== null && !isOlderPost(a.publishedOn, a.detectedAt)
  );
}

const SEVERITY_MARK: Record<number, string> = { 1: "🔵", 2: "🟠", 3: "🔴" };

const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Pure: the channel post, in Telegram's HTML formatting. */
export function channelPost(a: ChannelAlert, site: string): string {
  const severity = SEVERITY_LABELS[a.severity] ?? String(a.severity);
  const category = CATEGORY_LABELS[a.category as Category] ?? a.category;
  const source = CHANNEL_SOURCES.get(a.url) ?? a.url;
  return [
    `${SEVERITY_MARK[a.severity] ?? ""} <b>${escapeHtml(a.title)}</b>`.trim(),
    "",
    escapeHtml(a.summary),
    "",
    `${severity} · ${escapeHtml(category)} · <a href="${encodeURI(a.url)}">${escapeHtml(source)}</a>`,
    `<a href="${site}${a.proof}">✓ Verify on-chain proof</a>`,
  ].join("\n");
}

/** Public address of the app, for links in posts. */
function siteUrl() {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return host ? `https://${host}` : "https://sol-watch-phi.vercel.app";
}

/**
 * Posts the alert to the public Telegram channel when it qualifies. Best
 * effort: does nothing without TELEGRAM_BOT_TOKEN and TELEGRAM_CHANNEL, and
 * never throws, so a Telegram outage cannot lose an alert.
 */
export async function postToChannel(a: ChannelAlert): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const channel = process.env.TELEGRAM_CHANNEL;
  if (!token || !channel || !isChannelAlert(a)) return;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        chat_id: channel,
        text: channelPost(a, siteUrl()),
        parse_mode: "HTML",
        link_preview_options: { is_disabled: true },
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) console.error("Telegram channel post failed:", res.status, (await res.text()).slice(0, 300));
  } catch (e) {
    console.error("Telegram channel post failed:", e instanceof Error ? e.message : e);
  }
}
