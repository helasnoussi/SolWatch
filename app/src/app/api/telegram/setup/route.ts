import { NextResponse, type NextRequest } from "next/server";
import { siteUrl } from "@/lib/site";
import { telegramApi } from "@/lib/telegram-bot";

/**
 * One-off (CRON_SECRET): points @SolWatchAppBot's webhook at this deployment
 * with TELEGRAM_WEBHOOK_SECRET and sets its command menu. Run again after
 * changing the secret or the domain:
 *   curl -X POST -H "Authorization: Bearer $CRON_SECRET" <site>/api/telegram/setup
 */
export async function POST(request: NextRequest) {
  if (request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!process.env.TELEGRAM_BOT_TOKEN || !process.env.TELEGRAM_WEBHOOK_SECRET) {
    return NextResponse.json({ error: "TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET are required" }, { status: 500 });
  }
  const call = async (method: string, body: Record<string, unknown>) => (await telegramApi(method, body)).json();
  const webhook = await call("setWebhook", {
    url: `${siteUrl()}/api/telegram/webhook`,
    secret_token: process.env.TELEGRAM_WEBHOOK_SECRET,
    allowed_updates: ["message", "my_chat_member"],
    drop_pending_updates: true,
  });
  const commands = await call("setMyCommands", {
    commands: [
      { command: "start", description: "Connect your SolWatch account" },
      { command: "stop", description: "Stop personal alerts" },
    ],
  });
  const info = await call("getWebhookInfo", {});
  return NextResponse.json({ webhook, commands, info: info.result });
}
