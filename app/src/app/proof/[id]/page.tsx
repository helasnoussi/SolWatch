import Link from "next/link";
import { notFound } from "next/navigation";
import { createSolanaRpc } from "@solana/kit";
import { Logo } from "@/components/logo";
import { CATEGORIES, CATEGORY_LABELS, SEVERITY_LABELS } from "@/lib/categories";
import { explorerAddress, explorerTx, rpcUrl, toHex } from "@/lib/solana/program";
import { isOfficialSource } from "@/lib/public-alerts";
import { loadProof } from "@/lib/solana/proof";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { createSupabaseServer } from "@/lib/supabase/server";
import { VerifyForm } from "./verify-form";

/**
 * Public proof page: reads the alert straight from Solana and lets anyone
 * re-hash a summary or URL to check it matches what the agent logged.
 * `id` is a transaction signature, or an Alert account for alerts logged
 * before the switch to events.
 */
export default async function ProofPage({ params }: PageProps<"/proof/[id]">) {
  const { id } = await params;
  const alert = await loadProof(createSolanaRpc(rpcUrl()), id);
  if (!alert) notFound();
  const isAccount = alert.kind === "account";

  // If the viewer owns this alert, prefill the check with the stored text.
  const supabase = await createSupabaseServer();
  const { data: own } = await supabase
    .from("alerts")
    .select("title, summary, watches(url)")
    .eq(isAccount ? "alert_pda" : "tx_signature", id)
    .limit(1)
    .maybeSingle();
  const ownUrl = (own?.watches as unknown as { url: string } | null)?.url;

  // Alerts about official Solana pages are public (see /alerts): show their
  // text to anyone, so a shared proof link says what it proves.
  const shown = own ? { title: own.title, summary: own.summary, url: ownUrl } : await publicAlert(isAccount, id);

  const rows: [string, string][] = [
    ["Alert index", alert.index?.toString() ?? "—"],
    ["Logged at (on-chain clock)", alert.loggedAt.toUTCString()],
    ["Severity", SEVERITY_LABELS[alert.severity] ?? String(alert.severity)],
    ["Category", CATEGORY_LABELS[CATEGORIES[alert.category]] ?? String(alert.category)],
    ["URL hash", toHex(alert.urlHash)],
    ["Content hash", toHex(alert.contentHash)],
    ["Summary hash", toHex(alert.summaryHash)],
  ];

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-8">
      <Link href="/">
        <Logo />
      </Link>
      <h1 className="mt-10 text-2xl font-semibold">On-chain proof</h1>
      <p className="mt-2 text-sm text-muted">
        {isAccount
          ? "Read live from Solana devnet. This account was created by the SolWatch program and can only be written once, by the agent wallet that owns the registry."
          : "Read live from Solana devnet. This transaction was accepted by the SolWatch program, which only lets the agent wallet that owns the registry record alerts. A confirmed transaction cannot be changed."}
      </p>

      {shown && (
        <div className="mt-6 rounded-xl border border-border bg-surface p-4">
          <p className="font-medium">{shown.title}</p>
          {!own && <p className="mt-1 text-sm text-muted">{shown.summary}</p>}
        </div>
      )}

      <dl className="mt-6 divide-y divide-border rounded-2xl border border-border bg-surface text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="grid gap-1 p-3 sm:grid-cols-[200px_1fr]">
            <dt className="text-muted">{k}</dt>
            <dd className="break-all font-mono text-xs sm:text-sm">{v}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-3 flex flex-wrap gap-4 text-xs">
        <a
          href={isAccount ? explorerAddress(id) : explorerTx(id)}
          target="_blank"
          rel="noreferrer"
          className="text-sol-green hover:underline"
        >
          {isAccount ? "Alert account on Explorer ↗" : "Transaction on Explorer ↗"}
        </a>
        <a href={explorerAddress(alert.registry)} target="_blank" rel="noreferrer" className="text-muted hover:underline">
          Registry ↗
        </a>
        <Link href="/alerts" className="text-muted hover:underline">
          Latest alerts
        </Link>
      </div>

      <VerifyForm
        summaryHash={toHex(alert.summaryHash)}
        urlHash={toHex(alert.urlHash)}
        defaultSummary={shown?.summary ?? ""}
        defaultUrl={shown?.url ?? ""}
      />
    </main>
  );
}

/** The text of an alert about an official source, or null for anything else. */
async function publicAlert(isAccount: boolean, id: string) {
  try {
    const { data } = await createSupabaseAdmin()
      .from("alerts")
      .select("title, summary, watches!inner(url)")
      .eq(isAccount ? "alert_pda" : "tx_signature", id)
      .limit(1)
      .maybeSingle();
    const url = (data?.watches as unknown as { url: string } | null)?.url;
    return data && url && isOfficialSource(url) ? { title: data.title, summary: data.summary, url } : null;
  } catch {
    return null;
  }
}
