"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { LocalTime } from "@/components/local-time";
import { CATEGORY_LABELS, SEVERITY_LABELS, type Category } from "@/lib/categories";
import { formatPublished, isOlderPost } from "@/lib/published";
import { explorerTx, proofPath } from "@/lib/solana/program";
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
  published_on?: string | null;
};

const severityStyle: Record<number, string> = {
  1: "bg-sky-500/15 text-sky-300",
  2: "bg-amber-500/15 text-amber-300",
  3: "bg-red-500/20 text-red-300",
};

export const ALERT_EVENT = "solwatch:alert";

/**
 * Voice errors saved by the old pipeline, when voices were generated with the
 * alert. The voice is now made on first listen, so the play button replaces them.
 */
const isVoiceError = (error: string) => error.startsWith("voice:") || error.startsWith("audio upload:");

/** Turns raw provider errors into a short note for the card. */
export function friendlyError(error: string): string {
  if (error.startsWith("solana:")) return "On-chain proof could not be written for this alert.";
  return error;
}

type VoiceStatus = "loading" | "error";

/** One request per alert at a time, so autoplay and a click never pay for the same voice twice. */
const voiceRequests = new Map<string, Promise<string>>();

function requestVoice(alertId: string): Promise<string> {
  let request = voiceRequests.get(alertId);
  if (!request) {
    request = fetch(`/api/alerts/${alertId}/voice`, { method: "POST" }).then(async (res) => {
      const body = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok || !body.url) throw new Error(body.error ?? `HTTP ${res.status}`);
      return body.url;
    });
    voiceRequests.set(alertId, request);
    // A failed request (e.g. out of ElevenLabs credits) can be retried later.
    request.catch(() => voiceRequests.delete(alertId));
  }
  return request;
}

/** Alerts are read one after another: severity jingle (ElevenLabs Sound Effects), then the voice. */
let playback: Promise<void> = Promise.resolve();

function playClip(url: string) {
  return new Promise<void>((resolve) => {
    const audio = new Audio(url);
    audio.addEventListener("ended", () => resolve(), { once: true });
    audio.addEventListener("error", () => resolve(), { once: true });
    audio.play().catch(() => resolve());
  });
}

/** The voice may still be generating while the jingle plays: it is awaited after the jingle. */
function playAlert(severity: number, voice: Promise<string | null>) {
  playback = playback.then(async () => {
    await playClip(`/sounds/severity-${severity}.mp3`);
    const voiceUrl = await voice;
    if (voiceUrl) await playClip(voiceUrl);
  });
}

export function AlertFeed({ userId, initialAlerts }: { userId: string; initialAlerts: AlertRow[] }) {
  const [alerts, setAlerts] = useState(initialAlerts);
  const [autoplay, setAutoplay] = useState(true);
  const autoplayRef = useRef(true);
  const [freshId, setFreshId] = useState<string | null>(null);
  const [voiceStatus, setVoiceStatus] = useState<Record<string, VoiceStatus>>({});
  // Alert whose play button was just pressed: its player starts as soon as the voice is ready.
  const [startId, setStartId] = useState<string | null>(null);
  const router = useRouter();

  /** Gets the alert's voice URL, generating the voice on first listen. Null if unavailable. */
  const loadVoice = useCallback(async (alertId: string): Promise<string | null> => {
    setVoiceStatus((s) => ({ ...s, [alertId]: "loading" }));
    try {
      const url = await requestVoice(alertId);
      setAlerts((prev) => prev.map((a) => (a.id === alertId ? { ...a, audio_url: url } : a)));
      setVoiceStatus((s) => {
        const next = { ...s };
        delete next[alertId];
        return next;
      });
      return url;
    } catch {
      setVoiceStatus((s) => ({ ...s, [alertId]: "error" }));
      return null;
    }
  }, []);

  // Alert ids already in the feed, so realtime and "Check now" never add or play one twice.
  const seenRef = useRef(new Set(initialAlerts.map((a) => a.id)));

  useEffect(() => {
    const supabase = createSupabaseBrowser();

    async function addAlert(row: AlertRow) {
      if (seenRef.current.has(row.id)) return;
      seenRef.current.add(row.id);
      let audioUrl: string | null = null;
      if (row.audio_path) {
        const { data } = await supabase.storage.from("alert-audio").createSignedUrl(row.audio_path, 3600);
        audioUrl = data?.signedUrl ?? null;
      }
      // Keep newest first even when rows arrive out of order (e.g. sample alerts copied with their original dates).
      setAlerts((prev) =>
        [{ ...row, audio_url: audioUrl }, ...prev].sort((a, b) => b.created_at.localeCompare(a.created_at)),
      );
      setFreshId(row.id);
      if (autoplayRef.current) {
        // Start generating now so the voice is (nearly) ready when the jingle ends.
        playAlert(row.severity, audioUrl ? Promise.resolve(audioUrl) : loadVoice(row.id));
      }
      // Refresh server data (on-chain counters, watch status) without losing the feed.
      router.refresh();
    }

    const channel = supabase
      .channel(`alerts-${userId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "alerts", filter: `user_id=eq.${userId}` },
        (payload) => void addAlert(payload.new as AlertRow),
      )
      .subscribe();

    // Fallback when the realtime socket dropped: "Check now" announces the new alert id.
    async function onCheckedAlert(event: Event) {
      const id = (event as CustomEvent<string>).detail;
      if (seenRef.current.has(id)) return;
      const { data } = await supabase.from("alerts").select("*").eq("id", id).maybeSingle();
      if (data) await addAlert(data as AlertRow);
    }
    window.addEventListener(ALERT_EVENT, onCheckedAlert);

    // Safety net for alerts that arrive by Firecrawl webhook while the realtime
    // socket is down: poll for anything newer than what the feed already shows.
    let since = new Date().toISOString();
    const poll = window.setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      const { data } = await supabase
        .from("alerts")
        .select("*")
        .gt("created_at", since)
        .order("created_at", { ascending: true });
      for (const row of (data ?? []) as AlertRow[]) {
        since = row.created_at > since ? row.created_at : since;
        await addAlert(row);
      }
    }, 5_000);

    return () => {
      window.clearInterval(poll);
      window.removeEventListener(ALERT_EVENT, onCheckedAlert);
      supabase.removeChannel(channel);
    };
  }, [userId, router, loadVoice]);

  return (
    <div className="mt-3">
      <label className="flex items-center gap-2 text-xs text-muted">
        <input
          type="checkbox"
          name="read-aloud"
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
              {isOlderPost(a.published_on, a.created_at) && (
                <span className="rounded-full bg-zinc-500/20 px-2 py-0.5 font-medium text-zinc-300">
                  Older post · {formatPublished(a.published_on!)}
                </span>
              )}
              <span className="ml-auto text-muted">
                <LocalTime iso={a.created_at} />
              </span>
            </div>
            <h3 className="mt-2 font-semibold">{a.title}</h3>
            <p className="mt-1 text-sm text-muted">{a.summary}</p>
            {a.audio_url ? (
              <audio controls autoPlay={a.id === startId} src={a.audio_url} className="mt-3 h-9 w-full" />
            ) : (
              <button
                type="button"
                disabled={voiceStatus[a.id] === "loading"}
                onClick={() => {
                  setStartId(a.id);
                  void loadVoice(a.id);
                }}
                className="mt-3 rounded-lg border border-border px-3 py-1.5 text-xs hover:border-sol-purple disabled:opacity-60"
              >
                {voiceStatus[a.id] === "loading"
                  ? "Generating voice…"
                  : voiceStatus[a.id] === "error"
                    ? "Voice unavailable, try again"
                    : "▶ Play voice"}
              </button>
            )}
            <div className="mt-3 flex flex-wrap gap-3 text-xs">
              {proofPath(a) && (
                <Link href={proofPath(a)!} className="text-sol-green hover:underline">
                  ✓ Verify on-chain proof
                </Link>
              )}
              {a.tx_signature && (
                <a href={explorerTx(a.tx_signature)} target="_blank" rel="noreferrer" className="text-muted hover:underline">
                  Transaction ↗
                </a>
              )}
              {a.errors?.some((e) => !isVoiceError(e)) && (
                <span className="text-amber-400">
                  {[...new Set(a.errors.filter((e) => !isVoiceError(e)).map(friendlyError))].join(" · ")}
                </span>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
