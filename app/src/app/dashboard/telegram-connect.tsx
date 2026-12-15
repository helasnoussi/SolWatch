"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { connectTelegram, disconnectTelegram, telegramConnected } from "./actions";

/** How long the dashboard waits for the user to press Start in Telegram. */
const WAIT_MS = 15 * 60_000;
const POLL_MS = 3_000;

export function TelegramConnect({ connected }: { connected: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [link, setLink] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);

  // Once the link is shown, notice when the bot has linked the account.
  useEffect(() => {
    if (!link || connected) return;
    const started = Date.now();
    const timer = setInterval(async () => {
      if (Date.now() - started > WAIT_MS) {
        clearInterval(timer);
        setLink(null);
      } else if (await telegramConnected()) {
        clearInterval(timer);
        setLink(null);
        router.refresh();
      }
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [link, connected, router]);

  if (connected) {
    return (
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="text-sol-green">✓ Alerts also arrive on Telegram</span>
        <button
          disabled={pending}
          onClick={() => startTransition(() => disconnectTelegram())}
          className="text-muted hover:text-foreground disabled:opacity-50"
        >
          Disconnect
        </button>
      </div>
    );
  }

  if (link) {
    // Without the Telegram app (desktop browser), t.me cannot hand the link
    // over: the same token works typed as a command, in Telegram Web or on a phone.
    const url = new URL(link);
    const bot = url.pathname.slice(1);
    const command = `/start ${url.searchParams.get("start")}`;
    return (
      <div className="space-y-2 text-xs">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <a
            href={link}
            target="_blank"
            rel="noreferrer"
            className="rounded-lg bg-sol-purple px-3 py-1.5 font-medium text-white hover:bg-sol-violet"
          >
            Open Telegram and press Start
          </a>
          <span className="text-muted">Waiting for Telegram… this link works for 15 minutes.</span>
        </div>
        <div className="text-muted">
          No Telegram app here? Open{" "}
          <a
            href={`https://web.telegram.org/k/#@${bot}`}
            target="_blank"
            rel="noreferrer"
            className="text-sol-green hover:underline"
          >
            @{bot} in Telegram Web
          </a>{" "}
          (or on your phone) and send:
          <div className="mt-1 flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-md border border-border bg-background px-2 py-1 font-mono text-foreground">
              {command}
            </code>
            <button
              onClick={() => navigator.clipboard?.writeText(command).then(() => setCopied(true))}
              className="shrink-0 rounded-md border border-border px-2 py-1 text-foreground hover:border-sol-purple"
            >
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
      <button
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const url = await connectTelegram();
            setFailed(!url);
            setLink(url);
          })
        }
        className="rounded-lg border border-border px-3 py-1.5 text-foreground hover:border-sol-purple disabled:opacity-50"
      >
        Get alerts on Telegram
      </button>
      <span className="text-muted">
        {failed ? "Could not create the link, please try again." : "Private messages, in your alert language."}
      </span>
    </div>
  );
}
