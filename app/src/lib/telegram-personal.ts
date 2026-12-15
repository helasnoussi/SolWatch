import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { CATEGORY_LABELS, SEVERITY_LABELS, type Category } from "./categories";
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

/** Pure: the private message, in Telegram's HTML formatting. */
export function personalMessage(a: PersonalAlert, site: string): string {
  const severity = SEVERITY_LABELS[a.severity] ?? String(a.severity);
  const category = CATEGORY_LABELS[a.category as Category] ?? a.category;
  return [
    `${SEVERITY_MARK[a.severity] ?? ""} <b>${escapeHtml(a.title)}</b>`.trim(),
    "",
    escapeHtml(a.summary),
    "",
    `${severity} · ${escapeHtml(category)} · <a href="${encodeURI(a.url)}">${escapeHtml(a.label)}</a>`,
    [a.proof && `<a href="${site}${a.proof}">✓ Verify on-chain proof</a>`, `<a href="${site}/dashboard">Dashboard</a>`]
      .filter(Boolean)
      .join(" · "),
  ].join("\n");
}

/**
 * Sends each watcher who linked Telegram their alert. Best effort: never
 * throws, so a Telegram outage cannot lose an alert. A user who blocked the
 * bot (403) is unlinked.
 */
export async function notifyWatchers(
  watchers: { user_id: string; label: string }[],
  alert: Omit<PersonalAlert, "label">,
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
    await Promise.allSettled(
      (links ?? []).map(async ({ user_id, chat_id }) => {
        const label = watchers.find((w) => w.user_id === user_id)?.label ?? new URL(alert.url).hostname;
        const res = await sendTelegramMessage(chat_id, personalMessage({ ...alert, label }, site));
        if (res.status === 403) await db.from("telegram_links").delete().eq("chat_id", chat_id);
        else if (!res.ok) console.error("Telegram alert failed:", res.status, (await res.text()).slice(0, 300));
      }),
    );
  } catch (e) {
    console.error("Telegram alerts failed:", e instanceof Error ? e.message : e);
  }
}

const DASHBOARD_HINT = () =>
  `Open your SolWatch dashboard (${siteUrl()}/dashboard) and press "Get alerts on Telegram" to connect your account.`;

/** Minimal shape of the Telegram updates the webhook asks for. */
export type TelegramUpdate = {
  message?: { chat: { id: number; type: string }; text?: string };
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

  if (cmd.command === "stop") {
    await db.from("telegram_links").delete().eq("chat_id", chatId);
    await reply("Disconnected: you will no longer get SolWatch alerts here. Connect again from your dashboard anytime.");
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
      await reply(`This link has expired or was already used. ${DASHBOARD_HINT()}`);
      return;
    }
    // One chat follows one SolWatch account: the latest one linked.
    await db.from("telegram_links").delete().eq("chat_id", chatId).neq("user_id", link.user_id);
    const { error } = await db
      .from("telegram_links")
      .update({ chat_id: chatId, linked_at: new Date().toISOString(), link_token_hash: null, link_expires_at: null })
      .eq("user_id", link.user_id);
    if (error) {
      console.error("Telegram link failed:", error.message);
      await reply("Something went wrong while connecting. Please try again from your dashboard.");
      return;
    }
    await reply(
      "✅ Connected. New alerts about the pages you watch on SolWatch will arrive here, in your alert language.\n\nSend /stop to disconnect.",
    );
    return;
  }

  const { data: linked } = await db.from("telegram_links").select("user_id").eq("chat_id", chatId).maybeSingle();
  await reply(
    linked
      ? "You are connected: new alerts about the pages you watch arrive here. Send /stop to disconnect."
      : `Hi! I send SolWatch alerts about the pages you watch. ${DASHBOARD_HINT()}`,
  );
}
