"use client";

import { useState, useTransition } from "react";
import { LocalTime } from "@/components/local-time";
import { deleteWatch, publishDemoPost, runMonitorNow, toggleWatch } from "./actions";
import { ALERT_EVENT } from "./alert-feed";

const PAUSED_MESSAGE = "Live analysis is paused for now. Existing alerts stay verifiable on-chain.";

export type WatchRow = {
  id: string;
  url: string;
  label: string;
  active: boolean;
  last_checked_at: string | null;
  last_status: string | null;
  firecrawl_monitor_id: string | null;
};

export function WatchList({ watches, demoUrl, guest }: { watches: WatchRow[]; demoUrl: string; guest: boolean }) {
  if (watches.length === 0) {
    return (
      <p className="mt-4 text-sm text-muted">
        {guest
          ? "No pages yet. Follow an official source above, or try the demo blog."
          : "No pages yet. Add a protocol blog or announcements page (up to 5), or an official source above."}
      </p>
    );
  }
  return (
    <ul className="mt-4 space-y-2">
      {watches.map((w) => (
        <WatchItem key={w.id} watch={w} isDemo={w.url === demoUrl} />
      ))}
    </ul>
  );
}

function WatchItem({ watch, isDemo }: { watch: WatchRow; isDemo: boolean }) {
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  async function checkNow() {
    setChecking(true);
    setResult(null);
    try {
      const res = await fetch(`/api/watches/${watch.id}/check`, { method: "POST" });
      const body = await res.json();
      if (res.status === 429) {
        setResult(body.error ?? "Please wait before checking again.");
        return;
      }
      if (body.status === "alert") window.dispatchEvent(new CustomEvent(ALERT_EVENT, { detail: body.alertId }));
      setResult(
        body.status === "alert"
          ? "New alert!"
          : body.status === "baseline"
            ? "Snapshot saved. Future changes will be detected."
            : body.status === "unchanged"
              ? "No change since last check."
              : body.status === "insignificant"
                ? "Changed, but nothing worth an alert."
                : body.status === "paused"
                  ? PAUSED_MESSAGE
                  : `Error: ${body.error ?? res.statusText}`,
      );
    } catch (e) {
      setResult(`Error: ${(e as Error).message}`);
    } finally {
      setChecking(false);
    }
  }

  return (
    <li className="rounded-2xl border border-border bg-surface p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate font-medium">{watch.label}</div>
          <a href={watch.url} target="_blank" rel="noreferrer" className="block truncate text-xs text-muted hover:underline">
            {watch.url}
          </a>
        </div>
        <label className="flex shrink-0 items-center gap-1 text-xs text-muted">
          <input
            type="checkbox"
            name="active"
            checked={watch.active}
            disabled={pending}
            onChange={(e) => startTransition(() => toggleWatch(watch.id, e.target.checked))}
          />
          active
        </label>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
        <button
          onClick={checkNow}
          disabled={checking}
          className="rounded-full bg-sol-purple/20 px-3 py-1 text-sol-purple hover:bg-sol-purple/30 disabled:opacity-60"
        >
          {checking ? "Agent working…" : "Check now"}
        </button>
        {isDemo && (
          <button
            onClick={() =>
              startTransition(async () => {
                const r = await publishDemoPost();
                setResult(r.message);
              })
            }
            disabled={pending}
            className="rounded-full bg-sol-green/15 px-3 py-1 text-sol-green hover:bg-sol-green/25 disabled:opacity-60"
          >
            Publish a demo announcement
          </button>
        )}
        <button
          onClick={() => confirm("Stop watching this page?") && startTransition(() => deleteWatch(watch.id))}
          className="ml-auto text-muted hover:text-red-400"
        >
          Remove
        </button>
      </div>
      {watch.firecrawl_monitor_id && (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-sol-teal">
          <span className="h-1.5 w-1.5 rounded-full bg-sol-teal" /> Firecrawl Monitor live · changes arrive by webhook
          <button
            onClick={() =>
              startTransition(async () => {
                const r = await runMonitorNow(watch.id);
                setResult(r.message);
              })
            }
            disabled={pending}
            className="ml-auto text-sol-teal underline-offset-2 hover:underline disabled:opacity-60"
          >
            Run monitor now
          </button>
        </p>
      )}
      <p className="mt-2 text-xs text-muted">
        {result ??
          (watch.last_checked_at
            ? watch.last_status === "live analysis paused"
              ? PAUSED_MESSAGE
              : (
                <>
                  Last check <LocalTime iso={watch.last_checked_at} /> · {watch.last_status}
                </>
              )
            : "Never checked")}
      </p>
    </li>
  );
}
