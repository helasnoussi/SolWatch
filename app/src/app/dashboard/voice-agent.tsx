"use client";

import { ConversationProvider, useConversation } from "@elevenlabs/react";
import { useRef, useState } from "react";
import { CATEGORY_LABELS, SEVERITY_LABELS, type Category } from "@/lib/categories";
import { LANGUAGES, isLanguageCode } from "@/lib/languages";
import { createSupabaseBrowser } from "@/lib/supabase/browser";

const FIRST_MESSAGES: Record<string, string> = {
  en: "Hi, I'm SolWatch. Want a quick briefing on your latest protocol alerts?",
  fr: "Bonjour, ici SolWatch. Je vous fais un point rapide sur vos dernières alertes ?",
  es: "Hola, soy SolWatch. ¿Quieres un resumen rápido de tus últimas alertas?",
  de: "Hallo, hier ist SolWatch. Soll ich dir kurz deine neuesten Warnungen zusammenfassen?",
  pt: "Olá, aqui é o SolWatch. Quer um resumo rápido dos seus alertas mais recentes?",
  it: "Ciao, sono SolWatch. Vuoi un breve riepilogo dei tuoi ultimi avvisi?",
};

/**
 * The user's data for the agent. Read in the browser with the user's session,
 * so RLS limits it to their own alerts and pages.
 */
const loadContext = {
  alerts: async (days = 30) => {
    const since = new Date(Date.now() - days * 86_400_000).toISOString();
    const { data, error } = await createSupabaseBrowser()
      .from("alerts")
      .select("title, summary, severity, category, created_at, tx_signature, watches(label)")
      .gte("created_at", since)
      .order("severity", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(15);
    if (error) return `Error reading alerts: ${error.message}`;
    return JSON.stringify({
      days,
      count: data.length,
      alerts: data.map((a) => ({
        title: a.title,
        summary: a.summary,
        severity: SEVERITY_LABELS[a.severity],
        category: CATEGORY_LABELS[a.category as Category] ?? a.category,
        page: (a.watches as unknown as { label: string } | null)?.label,
        date: a.created_at,
        onchain: Boolean(a.tx_signature),
      })),
    });
  },
  pages: async () => {
    const { data, error } = await createSupabaseBrowser()
      .from("watches")
      .select("label, url, active, last_checked_at, last_status");
    if (error) return `Error reading pages: ${error.message}`;
    return JSON.stringify(data);
  },
};

export function VoiceAgent({ language }: { language: string }) {
  return (
    <ConversationProvider>
      <VoiceAgentPanel language={language} />
    </ConversationProvider>
  );
}

function VoiceAgentPanel({ language }: { language: string }) {
  const [error, setError] = useState<string | null>(null);
  const [lastLine, setLastLine] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [typed, setTyped] = useState("");
  const answerStarted = useRef(false);
  const safety = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // In a noisy room the agent never hears the end of the question, so the user
  // can say they are done (or type): the mic is muted until the answer ends.
  function resumeListening() {
    clearTimeout(safety.current);
    answerStarted.current = false;
    setWaiting(false);
    conversation.setMuted(false);
  }

  const conversation = useConversation({
    onError: (message) => setError(String(message)),
    onMessage: ({ message, source }) => setLastLine(`${source === "user" ? "You" : "SolWatch"}: ${message}`),
    onModeChange: ({ mode }) => {
      if (mode === "speaking") answerStarted.current = true;
      else if (answerStarted.current) resumeListening();
    },
    onDisconnect: () => {
      clearTimeout(safety.current);
      answerStarted.current = false;
      setWaiting(false);
    },
  });
  const { status, isSpeaking } = conversation;
  const active = status === "connected" || status === "connecting";

  function waitForAnswer() {
    conversation.setMuted(true);
    answerStarted.current = false;
    setWaiting(true);
    clearTimeout(safety.current);
    safety.current = setTimeout(resumeListening, 20_000);
  }

  function sendTyped(e: React.FormEvent) {
    e.preventDefault();
    const text = typed.trim();
    if (!text) return;
    waitForAnswer();
    conversation.sendUserMessage(text);
    setLastLine(`You: ${text}`);
    setTyped("");
  }

  async function start() {
    setError(null);
    setLastLine(null);
    try {
      // Ask for the mic up front, then release it: the SDK opens its own stream
      // with echo cancellation, and a second open stream can defeat it.
      const probe = await navigator.mediaDevices.getUserMedia({ audio: true });
      probe.getTracks().forEach((track) => track.stop());
      const res = await fetch("/api/agent/token");
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? res.statusText);
      const code = isLanguageCode(language) ? language : "en";
      const [alertsContext, pagesContext] = await Promise.all([loadContext.alerts(), loadContext.pages()]);
      conversation.startSession({
        signedUrl: body.signedUrl,
        connectionType: "websocket",
        dynamicVariables: {
          user_language: LANGUAGES[code],
          greeting: FIRST_MESSAGES[code] ?? FIRST_MESSAGES.en,
          alerts_context: alertsContext,
          pages_context: pagesContext,
        },
        overrides: {
          agent: { language: code },
          ...(code === "en" ? {} : { tts: { modelId: "eleven_flash_v2_5" } }),
        },
      });
    } catch (e) {
      const name = (e as Error).name;
      setError(
        name === "NotAllowedError"
          ? "Microphone blocked. Allow it for this site in your browser settings (lock icon next to the address), then try again."
          : name === "NotFoundError"
            ? "No microphone found on this device."
            : (e as Error).message,
      );
    }
  }

  return (
    <div className="rounded-2xl border border-border bg-surface p-4">
      <div className="flex items-center gap-3">
        <button
          onClick={active ? () => conversation.endSession() : start}
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-xl transition ${
            active ? "bg-red-500/20 text-red-300 hover:bg-red-500/30" : "bg-sol-purple text-white hover:bg-sol-violet"
          } ${isSpeaking ? "ring-4 ring-sol-green/40" : ""}`}
          aria-label={active ? "End conversation" : "Talk to SolWatch"}
        >
          {active ? "■" : "🎙"}
        </button>
        <div className="min-w-0">
          <div className="font-medium">Ask SolWatch out loud</div>
          <div className="text-xs text-muted">
            {status === "connected"
              ? isSpeaking
                ? "Speaking…"
                : waiting
                  ? "Thinking…"
                  : "Listening… try “Any critical alerts this week?”"
              : status === "connecting"
                ? "Connecting…"
                : "Voice analyst powered by ElevenAgents. It reads only your alerts. Headphones recommended."}
          </div>
        </div>
      </div>
      {status === "connected" && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            onClick={waitForAnswer}
            disabled={waiting || isSpeaking}
            className="rounded-full border border-border px-3 py-1.5 text-xs hover:border-sol-green disabled:opacity-40"
          >
            ✓ Done talking
          </button>
          <form onSubmit={sendTyped} className="flex min-w-0 flex-1 gap-2">
            <input
              name="question"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder="Noisy room? Type your question"
              className="min-w-0 flex-1 rounded-full border border-border bg-transparent px-3 py-1.5 text-xs outline-none focus:border-sol-purple"
            />
            <button
              type="submit"
              disabled={!typed.trim() || waiting}
              className="rounded-full bg-sol-purple px-3 py-1.5 text-xs text-white disabled:opacity-40"
            >
              Ask
            </button>
          </form>
        </div>
      )}
      {lastLine && <p className="mt-3 line-clamp-3 text-sm text-muted">{lastLine}</p>}
      {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
    </div>
  );
}
