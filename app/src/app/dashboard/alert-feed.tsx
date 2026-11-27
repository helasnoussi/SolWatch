"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CATEGORY_LABELS, SEVERITY_LABELS, type Category } from "@/lib/categories";
import { explorerTx } from "@/lib/solana/program";
import { createSupabaseBrowser } from "@/lib/supabase/browser";

export type AlertRow = {
  id: string;
  title: string;
  summary: string;
  severity: number;
  category: string;
  audio_path: string | null;
  audio_url: string | null;
  tx_signature: string | null;
  alert_pda: string | null;
  errors: string[];
  created_at: string;
};

const severityStyle: Record<number, string> = {
  1: "bg-sky-500/15 text-sky-300",
  2: "bg-amber-500/15 text-amber-300",
  3: "bg-red-500/20 text-red-300",
};

/** Severity jingle (ElevenLabs Sound Effects), then the spoken alert. */
function playAlert(severity: number, voiceUrl: string | null) {
  const jingle = new Audio(`/sounds/severity-${severity}.mp3`);
  const speak = () => {
    if (voiceUrl) new Audio(voiceUrl).play().catch(() => {});
  };
  jingle.addEventListener("ended", speak, { once: true });
  jingle.play().catch(speak);
}

export function AlertFeed({ userId, initialAlerts }: { userId: string; initialAlerts: AlertRow[] }) {
  const [alerts, setAlerts] = useState(initialAlerts);
  const [autoplay, setAutoplay] = useState(true);
  const autoplayRef = useRef(true);
  const [freshId, setFreshId] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    const supabase = createSupabaseBrowser();
    const channel = supabase
      .channel(`alerts-${userId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "alerts", filter: `user_id=eq.${userId}` },
        async (payload) => {
          const row = payload.new as AlertRow;
          let audioUrl: string | null = null;
          if (row.audio_path) {
            const { data } = await supabase.storage.from("alert-audio").createSignedUrl(row.audio_path, 3600);
            audioUrl = data?.signedUrl ?? null;
          }
          setAlerts((prev) => [{ ...row, audio_url: audioUrl }, ...prev]);
          setFreshId(row.id);
          if (autoplayRef.current) playAlert(row.severity, audioUrl);
          // Refresh server data (on-chain counters, watch status) without losing the feed.
          router.refresh();
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, router]);

  return (
    <div className="mt-3">
      <label className="flex items-center gap-2 text-xs text-muted">
        <input
          type="checkbox"
          checked={autoplay}
          onChange={(e) => {
            setAutoplay(e.target.checked);
            autoplayRef.current = e.target.checked;
          }}
        />
        Read new alerts aloud
        <span className="ml-auto flex items-center gap-1.5">
          <span className="h-2 w-2 animate-pulse rounded-full bg-sol-green" /> live
        </span>
      </label>

      {alerts.length === 0 && (
        <p className="mt-6 text-sm text-muted">
          No alerts yet. The agent checks your pages every day, or press “Check now”.
        </p>
      )}

      <ul className="mt-3 space-y-3">
        {alerts.map((a) => (
          <li
            key={a.id}
            className={`rounded-2xl border bg-surface p-4 transition ${
              a.id === freshId ? "border-sol-green" : "border-border"
            }`}
          >
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className={`rounded-full px-2 py-0.5 font-medium ${severityStyle[a.severity]}`}>
                {SEVERITY_LABELS[a.severity]}
              </span>
              <span className="text-muted">{CATEGORY_LABELS[a.category as Category] ?? a.category}</span>
              <span className="ml-auto text-muted">{new Date(a.created_at).toLocaleString()}</span>
            </div>
            <h3 className="mt-2 font-semibold">{a.title}</h3>
            <p className="mt-1 text-sm text-muted">{a.summary}</p>
            {a.audio_url && <audio controls src={a.audio_url} className="mt-3 h-9 w-full" />}
            <div className="mt-3 flex flex-wrap gap-3 text-xs">
              {a.alert_pda && (
                <Link href={`/proof/${a.alert_pda}`} className="text-sol-green hover:underline">
                  ✓ Verify on-chain proof
                </Link>
              )}
              {a.tx_signature && (
                <a href={explorerTx(a.tx_signature)} target="_blank" rel="noreferrer" className="text-muted hover:underline">
                  Transaction ↗
                </a>
              )}
              {a.errors?.length > 0 && <span className="text-amber-400">{a.errors.join(" · ")}</span>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
