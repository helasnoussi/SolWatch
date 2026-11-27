import Link from "next/link";
import { notFound } from "next/navigation";
import { createSolanaRpc, isAddress } from "@solana/kit";
import { fetchMaybeAlert } from "@/generated/solwatch/src/generated";
import { Logo } from "@/components/logo";
import { CATEGORIES, CATEGORY_LABELS, SEVERITY_LABELS } from "@/lib/categories";
import { SOLWATCH_PROGRAM_ADDRESS, explorerAddress, rpcUrl, toHex } from "@/lib/solana/program";
import { createSupabaseServer } from "@/lib/supabase/server";
import { VerifyForm } from "./verify-form";

/**
 * Public proof page: reads the Alert account straight from Solana and lets
 * anyone re-hash a summary or URL to check it matches what the agent logged.
 */
export default async function ProofPage({ params }: PageProps<"/proof/[pda]">) {
  const { pda } = await params;
  if (!isAddress(pda)) notFound();

  const account = await fetchMaybeAlert(createSolanaRpc(rpcUrl()), pda);
  if (!account.exists || account.programAddress !== SOLWATCH_PROGRAM_ADDRESS) notFound();
  const alert = account.data;

  // If the viewer owns this alert, prefill the check with the stored text.
  const supabase = await createSupabaseServer();
  const { data: own } = await supabase
    .from("alerts")
    .select("title, summary, watches(url)")
    .eq("alert_pda", pda)
    .maybeSingle();
  const ownUrl = (own?.watches as unknown as { url: string } | null)?.url;

  const loggedAt = new Date(Number(alert.loggedAt) * 1000);
  const rows: [string, string][] = [
    ["Alert index", alert.index.toString()],
    ["Logged at (on-chain clock)", loggedAt.toUTCString()],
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
        Read live from Solana devnet. This account was created by the SolWatch program and can only be
        written once, by the agent wallet that owns the registry.
      </p>

      {own && <p className="mt-6 rounded-xl border border-border bg-surface p-4 font-medium">{own.title}</p>}

      <dl className="mt-6 divide-y divide-border rounded-2xl border border-border bg-surface text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="grid gap-1 p-3 sm:grid-cols-[200px_1fr]">
            <dt className="text-muted">{k}</dt>
            <dd className="break-all font-mono text-xs sm:text-sm">{v}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-3 flex flex-wrap gap-4 text-xs">
        <a href={explorerAddress(pda)} target="_blank" rel="noreferrer" className="text-sol-green hover:underline">
          Alert account on Explorer ↗
        </a>
        <a href={explorerAddress(alert.registry)} target="_blank" rel="noreferrer" className="text-muted hover:underline">
          Registry ↗
        </a>
      </div>

      <VerifyForm
        summaryHash={toHex(alert.summaryHash)}
        urlHash={toHex(alert.urlHash)}
        defaultSummary={own?.summary ?? ""}
        defaultUrl={ownUrl ?? ""}
      />
    </main>
  );
}
