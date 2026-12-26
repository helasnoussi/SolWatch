import "server-only";
import { createClient, createKeyPairSignerFromBytes, type KeyPairSigner } from "@solana/kit";
import { solanaRpc } from "@solana/kit-plugin-rpc";
import { signer } from "@solana/kit-plugin-signer";
import {
  fetchMaybeRegistry,
  getRecordAlertInstruction,
  solwatchProgram,
} from "@/generated/solwatch/src/generated";
import { CATEGORIES, type Category } from "@/lib/categories";
import { AGENT_REGISTRY, rpcSubscriptionsUrl, rpcUrl } from "./program";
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
 * is the proof. Always writes to AGENT_REGISTRY, never to a registry derived
 * from the current key: after a key rotation that one would not be official,
 * and its proofs would silently fail verification. The program rejects the
 * call (Unauthorized) if the key is not the registry's authority. Transient
 * send failures are retried (see retry.ts).
 */
export function logAlertOnchain(input: AlertInput): Promise<OnchainProof> {
  return withProofRetries(() => logAlertOnce(input));
}

async function logAlertOnce(input: AlertInput): Promise<OnchainProof> {
  const client = await getAgentClient();
  const instruction = getRecordAlertInstruction({
    authority: client.identity,
    registry: AGENT_REGISTRY,
    args: {
      urlHash: input.urlHash,
      contentHash: input.contentHash,
      summaryHash: input.summaryHash,
      severity: input.severity,
      category: CATEGORIES.indexOf(input.category),
    },
  });

  const result = await client.sendTransaction([instruction]);
  return { signature: String(result.context.signature) };
}

/** On-chain counters of the agent registry, for the dashboard. */
export async function getRegistryStats() {
  const client = await getAgentClient();
  const account = await fetchMaybeRegistry(client.rpc, AGENT_REGISTRY);
  return {
    registry: AGENT_REGISTRY,
    agent: client.identity.address,
    alertCount: account.exists ? Number(account.data.alertCount) : 0,
    criticalCount: account.exists ? Number(account.data.criticalCount) : 0,
  };
}
