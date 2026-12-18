"use client";

import { useState, useTransition } from "react";
import { LocalTime } from "@/components/local-time";
import type { DashboardText } from "@/lib/i18n/dashboard";
import { fill } from "@/lib/i18n/fill";
import { statusLabel } from "@/lib/i18n/labels";
import { deleteWatch, publishDemoPost, runMonitorNow, toggleWatch } from "./actions";
import { ALERT_EVENT } from "./alert-feed";

export type WatchRow = {
  id: string;
  url: string;
  label: string;
  active: boolean;
  last_checked_at: string | null;
  last_status: string | null;
  firecrawl_monitor_id: string | null;
};

export function WatchList({
  watches,
  demoUrl,
  guest,
  t,
}: {
  watches: WatchRow[];
  demoUrl: string;
  guest: boolean;
  t: DashboardText;
}) {
  if (watches.length === 0) {
    return (
      <p className="mt-4 text-sm text-muted">
        {guest ? t.noPagesGuest : t.noPages}
      </p>
    );
  }
  return (
    <ul className="mt-4 space-y-2">
      {watches.map((w) => (
        <WatchItem key={w.id} watch={w} isDemo={w.url === demoUrl} t={t} />
      ))}
    </ul>
  );
}

function WatchItem({ watch, isDemo, t }: { watch: WatchRow; isDemo: boolean; t: DashboardText }) {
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
        setResult(t[body.code as keyof DashboardText] ?? body.error ?? t.checkCooldown);
        return;
      }
      if (body.status === "alert") window.dispatchEvent(new CustomEvent(ALERT_EVENT, { detail: body.alertId }));
      setResult(
        body.status === "alert"
          ? t.resultAlert
          : body.status === "baseline"
            ? t.resultBaseline
            : body.status === "unchanged"
              ? t.resultUnchanged
              : body.status === "insignificant"
                ? t.resultInsignificant
                : body.status === "paused"
                  ? t.paused
                  : fill(t.errorPrefix, { error: body.error ?? res.statusText }),
      );
    } catch (e) {
      setResult(fill(t.errorPrefix, { error: (e as Error).message }));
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
          {t.active}
        </label>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
        <button
          onClick={checkNow}
          disabled={checking}
          className="rounded-full bg-sol-purple/20 px-3 py-1 text-sol-purple hover:bg-sol-purple/30 disabled:opacity-60"
        >
          {checking ? t.agentWorking : t.checkNow}
        </button>
        {isDemo && (
          <button
            onClick={() =>
              startTransition(async () => {
                const r = await publishDemoPost();
                setResult(t[r.message]);
              })
            }
            disabled={pending}
            className="rounded-full bg-sol-green/15 px-3 py-1 text-sol-green hover:bg-sol-green/25 disabled:opacity-60"
          >
            {t.publishDemo}
          </button>
        )}
        <button
          onClick={() => confirm(t.confirmRemove) && startTransition(() => deleteWatch(watch.id))}
          className="ml-auto text-muted hover:text-red-400"
        >
          {t.remove}
        </button>
      </div>
      {watch.firecrawl_monitor_id && (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-sol-teal">
          <span className="h-1.5 w-1.5 rounded-full bg-sol-teal" /> {t.monitorLive}
          <button
            onClick={() =>
              startTransition(async () => {
                const r = await runMonitorNow(watch.id);
                setResult(t[r.message]);
              })
            }
            disabled={pending}
            className="ml-auto text-sol-teal underline-offset-2 hover:underline disabled:opacity-60"
          >
            {t.runMonitor}
          </button>
        </p>
      )}
      <p className="mt-2 text-xs text-muted">
        {result ??
          (watch.last_checked_at
            ? watch.last_status === "live analysis paused"
              ? t.paused
              : (
                <>
                  {t.lastCheck} <LocalTime iso={watch.last_checked_at} /> · {statusLabel(t, watch.last_status)}
                </>
              )
            : t.neverChecked)}
      </p>
    </li>
  );
}
