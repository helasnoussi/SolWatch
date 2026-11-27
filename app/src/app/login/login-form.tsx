"use client";

import { useState } from "react";
import { createSupabaseBrowser } from "@/lib/supabase/browser";

export function LoginForm() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [message, setMessage] = useState("");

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
    return <p className="mt-6 text-sm text-sol-green">Check your inbox and open the link on this device.</p>;
  }

  return (
    <form onSubmit={onSubmit} className="mt-6 space-y-3">
      <input
        type="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="you@example.com"
        className="w-full rounded-lg border border-border bg-background px-3 py-2 outline-none focus:border-sol-purple"
      />
      <button
        disabled={state === "sending"}
        className="w-full rounded-lg bg-sol-purple py-2 font-medium text-white hover:bg-sol-violet disabled:opacity-60"
      >
        {state === "sending" ? "Sending…" : "Email me a link"}
      </button>
      {state === "error" && <p className="text-sm text-red-400">{message}</p>}
    </form>
  );
}
