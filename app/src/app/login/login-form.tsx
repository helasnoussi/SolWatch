"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createSupabaseBrowser } from "@/lib/supabase/browser";

/** The form's text, in the page's language. */
export type LoginFormText = Record<"guest" | "opening" | "or" | "emailPlaceholder" | "send" | "sending" | "sent", string>;

export function LoginForm({ t }: { t: LoginFormText }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [message, setMessage] = useState("");
  const [guestLoading, setGuestLoading] = useState(false);
  const router = useRouter();

  async function tryAsGuest() {
    setGuestLoading(true);
    const { error } = await createSupabaseBrowser().auth.signInAnonymously();
    if (error) {
      setGuestLoading(false);
      setState("error");
      setMessage(error.message);
    } else {
      router.push("/dashboard");
      router.refresh();
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    const { error } = await createSupabaseBrowser().auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) {
      setState("error");
      setMessage(error.message);
    } else {
      setState("sent");
    }
  }

  if (state === "sent") {
    return <p className="mt-6 text-sm text-sol-green">{t.sent}</p>;
  }

  return (
    <>
    <button
      type="button"
      onClick={tryAsGuest}
      disabled={guestLoading}
      className="mt-6 w-full rounded-lg bg-sol-green py-2 font-medium text-black hover:bg-sol-teal disabled:opacity-60"
    >
      {guestLoading ? t.opening : t.guest}
    </button>
    <div className="mt-6 flex items-center gap-3 text-xs text-muted">
      <span className="h-px flex-1 bg-border" /> {t.or} <span className="h-px flex-1 bg-border" />
    </div>
    <form onSubmit={onSubmit} className="mt-4 space-y-3">
      <input
        type="email"
        name="email"
        autoComplete="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder={t.emailPlaceholder}
        className="w-full rounded-lg border border-border bg-background px-3 py-2 outline-none focus:border-sol-purple"
      />
      <button
        disabled={state === "sending"}
        className="w-full rounded-lg bg-sol-purple py-2 font-medium text-white hover:bg-sol-violet disabled:opacity-60"
      >
        {state === "sending" ? t.sending : t.send}
      </button>
      {state === "error" && <p className="text-sm text-red-400">{message}</p>}
    </form>
    </>
  );
}
