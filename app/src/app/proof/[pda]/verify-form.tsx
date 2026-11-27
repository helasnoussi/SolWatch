"use client";

import { useState } from "react";

async function sha256Hex(text: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

type Result = "match" | "mismatch" | null;

export function VerifyForm(props: {
  summaryHash: string;
  urlHash: string;
  defaultSummary: string;
  defaultUrl: string;
}) {
  const [summary, setSummary] = useState(props.defaultSummary);
  const [url, setUrl] = useState(props.defaultUrl);
  const [summaryResult, setSummaryResult] = useState<Result>(null);
  const [urlResult, setUrlResult] = useState<Result>(null);

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setSummaryResult(summary ? ((await sha256Hex(summary)) === props.summaryHash ? "match" : "mismatch") : null);
    setUrlResult(url ? ((await sha256Hex(url)) === props.urlHash ? "match" : "mismatch") : null);
  }

  return (
    <form onSubmit={verify} className="mt-10 rounded-2xl border border-border bg-surface p-5">
      <h2 className="font-semibold">Check it yourself</h2>
      <p className="mt-1 text-sm text-muted">
        Paste the alert text you received and the page it is about. Your browser hashes them with SHA-256
        and compares the result with the hashes stored on-chain. Nothing is sent to a server.
      </p>
      <label className="mt-4 block text-xs text-muted">Alert summary</label>
      <textarea
        value={summary}
        onChange={(e) => setSummary(e.target.value)}
        rows={4}
        className="mt-1 w-full rounded-lg border border-border bg-background p-3 text-sm outline-none focus:border-sol-purple"
      />
      <Badge result={summaryResult} />
      <label className="mt-4 block text-xs text-muted">Watched page URL</label>
      <input
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-sol-purple"
      />
      <Badge result={urlResult} />
      <button className="mt-5 rounded-lg bg-sol-purple px-5 py-2 text-sm font-medium text-white hover:bg-sol-violet">
        Verify against Solana
      </button>
    </form>
  );
}

function Badge({ result }: { result: Result }) {
  if (!result) return null;
  return result === "match" ? (
    <p className="mt-2 text-sm text-sol-green">✓ Matches the on-chain hash: this text was not altered.</p>
  ) : (
    <p className="mt-2 text-sm text-red-400">✗ Does not match the on-chain hash.</p>
  );
}
