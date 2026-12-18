import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { dashboardText, type DashboardText } from "./i18n/dashboard";
import { fill } from "./i18n/fill";
import { categoryLabel, severityLabel } from "./i18n/labels";
import { isLanguageCode } from "./languages";
import { siteUrl } from "./site";
import { createSupabaseAdmin } from "./supabase/admin";
import { SEVERITY_MARK } from "./telegram-channel";
import { escapeHtml, sendTelegramMessage } from "./telegram-bot";

// Personal alerts: each user links their account to a private chat with
// @SolWatchAppBot and gets the alerts of their own watches there.
// Linking: the dashboard creates a one-time token (only its hash is stored),
// the user opens t.me/<bot>?start=<token> and presses Start, and the webhook
// (/api/telegram/webhook) stores the chat id against the account.

export const BOT_USERNAME = process.env.TELEGRAM_BOT_USERNAME || "SolWatchAppBot";
/** How long a "Connect Telegram" link stays valid. */
export const LINK_TTL_MS = 15 * 60_000;

/** 32 URL-safe characters: fits Telegram's 64-character start parameter. */
export const newLinkToken = () => randomBytes(24).toString("base64url");
export const hashLinkToken = (token: string) => createHash("sha256").update(token).digest("hex");
export const botLink = (token: string) => `https://t.me/${BOT_USERNAME}?start=${token}`;

export type BotCommand = { command: "start"; token: string | null } | { command: "stop" } | { command: "other" };

/** Pure: reads "/start <token>", "/stop" (also "/start@SolWatchAppBot …" in groups). */
export function parseCommand(text: string | undefined): BotCommand {
  const match = /^\/(start|stop)(?:@\w+)?(?:\s+(\S+))?\s*$/.exec(text?.trim() ?? "");
  if (!match) return { command: "other" };
  return match[1] === "stop" ? { command: "stop" } : { command: "start", token: match[2] ?? null };
}

export type PersonalAlert = {
  title: string;
  summary: string;
  severity: number;
  category: string;
  url: string;
  /** The user's own name for the page. */
  label: string;
  /** Path of the public proof page, e.g. /proof/<signature>. */
  proof: string | null;
};

/** Pure: the private message, in Telegram's HTML formatting, with labels in the alert's language. */
export function personalMessage(a: PersonalAlert, site: string, t: DashboardText = dashboardText("en")): string {
  const severity = severityLabel(t, a.severity);
  const category = categoryLabel(t, a.category);
  return [
    `${SEVERITY_MARK[a.severity] ?? ""} <b>${escapeHtml(a.title)}</b>`.trim(),
    "",
    escapeHtml(a.summary),
    "",
    `${severity} · ${escapeHtml(category)} · <a href="${encodeURI(a.url)}">${escapeHtml(a.label)}</a>`,
    [
      a.proof && `<a href="${site}${a.proof}">${escapeHtml(t.verifyProof)}</a>`,
      `<a href="${site}/dashboard">${escapeHtml(t.tgDashboard)}</a>`,
    ]
      .filter(Boolean)
      .join(" · "),
  ].join("\n");
}

/**
 * Sends each watcher who linked Telegram their alert. Best effort: never
 * throws, so a Telegram outage cannot lose an alert. A user who blocked the
 * bot (403) is unlinked. `language` is the watchers' alert language (the
 * alert is already written in it): the labels follow.
 */
export async function notifyWatchers(
  watchers: { user_id: string; label: string }[],
  alert: Omit<PersonalAlert, "label">,
  language = "en",
): Promise<void> {
  if (!process.env.TELEGRAM_BOT_TOKEN || watchers.length === 0) return;
  try {
    const db = createSupabaseAdmin();
    const { data: links, error } = await db
      .from("telegram_links")
      .select("user_id, chat_id")
      .in(
        "user_id",
        watchers.map((w) => w.user_id),
      )
      .not("chat_id", "is", null);
    if (error) throw new Error(error.message);
    const site = siteUrl();
    const t = dashboardText(language);
    await Promise.allSettled(
      (links ?? []).map(async ({ user_id, chat_id }) => {
        const label = watchers.find((w) => w.user_id === user_id)?.label ?? new URL(alert.url).hostname;
        const res = await sendTelegramMessage(chat_id, personalMessage({ ...alert, label }, site, t));
        if (res.status === 403) await db.from("telegram_links").delete().eq("chat_id", chat_id);
        else if (!res.ok) console.error("Telegram alert failed:", res.status, (await res.text()).slice(0, 300));
      }),
    );
  } catch (e) {
    console.error("Telegram alerts failed:", e instanceof Error ? e.message : e);
  }
}

const dashboardHint = (t: DashboardText) =>
  fill(t.tgDashboardHint, { url: `${siteUrl()}/dashboard`, button: t.telegramConnect });

/** Pure: Telegram's language for the user ("fr", "pt-br", "zh-hans") as an alert language, if it is one. */
export function telegramLanguage(code: string | undefined): string | null {
  const base = code?.toLowerCase().split("-")[0] ?? "";
  return isLanguageCode(base) ? base : null;
}

/** Minimal shape of the Telegram updates the webhook asks for. */
export type TelegramUpdate = {
  message?: { chat: { id: number; type: string }; text?: string; from?: { language_code?: string } };
  my_chat_member?: { chat: { id: number; type: string }; new_chat_member: { status: string } };
};

/** Handles one update sent to the webhook; replies in the private chat. */
export async function handleUpdate(update: TelegramUpdate): Promise<void> {
  const db = createSupabaseAdmin();

  // The user blocked the bot: stop sending.
  const member = update.my_chat_member;
  if (member?.chat.type === "private" && member.new_chat_member.status === "kicked") {
    await db.from("telegram_links").delete().eq("chat_id", member.chat.id);
    return;
  }

  const message = update.message;
  if (!message || message.chat.type !== "private") return;
  const chatId = message.chat.id;
  const reply = (text: string) => sendTelegramMessage(chatId, text);
  const cmd = parseCommand(message.text);
  // Replies in the account's alert language, else in the language of the user's Telegram app.
  const textFor = async (userId?: string) => {
    let language = telegramLanguage(message.from?.language_code) ?? "en";
    if (userId) {
      const { data: profile } = await db.from("profiles").select("language").eq("user_id", userId).maybeSingle();
      if (typeof profile?.language === "string") language = profile.language;
    }
    return dashboardText(language);
  };
  const { data: linked } = await db.from("telegram_links").select("user_id").eq("chat_id", chatId).maybeSingle();

  if (cmd.command === "stop") {
    const t = await textFor(linked?.user_id as string | undefined);
    await db.from("telegram_links").delete().eq("chat_id", chatId);
    await reply(t.tgDisconnected);
    return;
  }

  if (cmd.command === "start" && cmd.token) {
    const { data: link } = await db
      .from("telegram_links")
      .select("user_id")
      .eq("link_token_hash", hashLinkToken(cmd.token))
      .gt("link_expires_at", new Date().toISOString())
      .maybeSingle();
    if (!link) {
      const t = await textFor();
      await reply(fill(t.tgLinkExpired, { hint: dashboardHint(t) }));
      return;
    }
    const t = await textFor(link.user_id as string);
    // One chat follows one SolWatch account: the latest one linked.
    await db.from("telegram_links").delete().eq("chat_id", chatId).neq("user_id", link.user_id);
    const { error } = await db
      .from("telegram_links")
      .update({ chat_id: chatId, linked_at: new Date().toISOString(), link_token_hash: null, link_expires_at: null })
      .eq("user_id", link.user_id);
    if (error) {
      console.error("Telegram link failed:", error.message);
      await reply(t.tgLinkFailed);
      return;
    }
    await reply(t.tgConnected);
    return;
  }

  const t = await textFor(linked?.user_id as string | undefined);
  await reply(linked ? t.tgAlreadyConnected : fill(t.tgHello, { hint: dashboardHint(t) }));
}
