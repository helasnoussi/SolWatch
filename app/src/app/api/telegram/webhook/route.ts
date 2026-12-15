import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { handleUpdate, type TelegramUpdate } from "@/lib/telegram-personal";

/** Telegram echoes the secret given to setWebhook in this header. */
function fromTelegram(header: string | null): boolean {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret || !header) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Updates for @SolWatchAppBot (/start <token>, /stop, bot blocked).
 * Registered by /api/telegram/setup. Always answers 200 to Telegram once
 * authenticated: an error is logged, never retried in a loop.
 */
export async function POST(request: NextRequest) {
  if (!fromTelegram(request.headers.get("x-telegram-bot-api-secret-token"))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    await handleUpdate((await request.json()) as TelegramUpdate);
  } catch (e) {
    console.error("Telegram update failed:", e instanceof Error ? e.message : e);
  }
  return NextResponse.json({ ok: true });
}
