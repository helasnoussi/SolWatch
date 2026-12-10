import "server-only";
import { createClient, createKeyPairSignerFromBytes, type KeyPairSigner } from "@solana/kit";
import { solanaRpc } from "@solana/kit-plugin-rpc";
import { signer } from "@solana/kit-plugin-signer";
import {
  fetchMaybeRegistry,
  findRegistryPda,
  getInitRegistryInstructionAsync,
  getRecordAlertInstructionAsync,
  solwatchProgram,
} from "@/generated/solwatch/src/generated";
import { CATEGORIES, type Category } from "@/lib/categories";
import { rpcSubscriptionsUrl, rpcUrl } from "./program";
import { withProofRetries } from "./retry";

let agentSigner: Promise<KeyPairSigner> | undefined;

/** The server-side wallet that signs every proof (SOLANA_AGENT_SECRET_KEY, JSON byte array). */
export function getAgentSigner(): Promise<KeyPairSigner> {
  agentSigner ??= (() => {
    const raw = process.env.SOLANA_AGENT_SECRET_KEY;
    if (!raw) throw new Error("SOLANA_AGENT_SECRET_KEY is not set");
    return createKeyPairSignerFromBytes(Uint8Array.from(JSON.parse(raw) as number[]));
  })();
  return agentSigner;
}

async function getAgentClient() {
  return createClient()
    .use(signer(await getAgentSigner()))
    .use(solanaRpc({
        rpcUrl: rpcUrl(),
        rpcSubscriptionsUrl: rpcSubscriptionsUrl(),
        transactionConfig: { version: 1 },
      }),)
    .use(solwatchProgram());
}

export type OnchainProof = { signature: string };

type AlertInput = {
  urlHash: Uint8Array;
  contentHash: Uint8Array;
  summaryHash: Uint8Array;
  severity: number;
  category: Category;
};

/**
 * Emits the alert hashes in an AlertRecorded event; the transaction signature
 * is the proof. Creates the agent's registry in the same transaction the
 * first time. Transient send failures are retried (see retry.ts).
 */
export function logAlertOnchain(input: AlertInput): Promise<OnchainProof> {
  return withProofRetries(() => logAlertOnce(input));
}

async function logAlertOnce(input: AlertInput): Promise<OnchainProof> {
  const client = await getAgentClient();
  const authority = client.identity;
  const [registry] = await findRegistryPda({ authority: authority.address });
  const existing = await fetchMaybeRegistry(client.rpc, registry);

  const instructions = [];
  if (!existing.exists) instructions.push(await getInitRegistryInstructionAsync({ authority }));
  instructions.push(
    await getRecordAlertInstructionAsync({
      authority,
      args: {
        urlHash: input.urlHash,
        contentHash: input.contentHash,
        summaryHash: input.summaryHash,
        severity: input.severity,
        category: CATEGORIES.indexOf(input.category),
      },
    }),
  );

  const result = await client.sendTransaction(instructions);
  return { signature: String(result.context.signature) };
}

/** On-chain counters of the agent registry, for the dashboard. */
export async function getRegistryStats() {
  const client = await getAgentClient();
  const [registry] = await findRegistryPda({ authority: client.identity.address });
  const account = await fetchMaybeRegistry(client.rpc, registry);
  return {
    registry,
    agent: client.identity.address,
    alertCount: account.exists ? Number(account.data.alertCount) : 0,
    criticalCount: account.exists ? Number(account.data.criticalCount) : 0,
  };
}
