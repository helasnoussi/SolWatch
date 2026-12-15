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
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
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
