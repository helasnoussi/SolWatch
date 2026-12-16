// Shared (server + browser safe) helpers around the Codama-generated client.
import {
  getAddressEncoder,
  getProgramDerivedAddress,
  getU64Encoder,
  getUtf8Encoder,
  type Address,
} from "@solana/kit";
import { SOLWATCH_PROGRAM_ADDRESS } from "@/generated/solwatch/src/generated";

export { SOLWATCH_PROGRAM_ADDRESS };

export const CLUSTER = "devnet";

/**
 * Registries whose alerts SolWatch vouches for: the PDA of each agent wallet
 * that ever signed proofs (["registry", agent]). Anyone can create a registry
 * in the program, so a proof only counts if it was written to one of these.
 * When the agent key is rotated, append the new registry and keep the old one.
 */
export const OFFICIAL_REGISTRIES: readonly Address[] = [
  // Agent B7ZDvZfrBsX4iMt7fzVYjESie2zd6VB21iG8ohTAwo8K, devnet
  "8os4rWy1D8dsNU8Jvj3kvGGUHd8JVutPayjFP6EHLaU7" as Address,
];

export const isOfficialRegistry = (registry: string) =>
  OFFICIAL_REGISTRIES.includes(registry as Address);

export const rpcUrl = () =>
  process.env.SOLANA_RPC_URL || "https://api.devnet.solana.com";

/** Websocket used to confirm transactions (some RPC providers lack slotSubscribe). */
export const rpcSubscriptionsUrl = () =>
  process.env.SOLANA_WS_URL || "wss://api.devnet.solana.com";

/** Alert PDA: ["alert", registry, index as u64 little-endian]. */
export async function findAlertPda(registry: Address, index: bigint): Promise<Address> {
  const [pda] = await getProgramDerivedAddress({
    programAddress: SOLWATCH_PROGRAM_ADDRESS,
    seeds: [
      getUtf8Encoder().encode("alert"),
      getAddressEncoder().encode(registry),
      getU64Encoder().encode(index),
    ],
  });
  return pda;
}

/**
 * Link to the public proof page of an alert. Alerts logged before
 * 2026-12-10 have their own Alert account (alert_pda); newer ones are proven
 * by the transaction that emitted the AlertRecorded event (tx_signature).
 */
export function proofPath(alert: { alert_pda: string | null; tx_signature: string | null }) {
  const id = alert.alert_pda ?? alert.tx_signature;
  return id ? `/proof/${id}` : null;
}

export const explorerTx =(signature: string) =>
  `https://explorer.solana.com/tx/${signature}?cluster=${CLUSTER}`;

export const explorerAddress = (address: string) =>
  `https://explorer.solana.com/address/${address}?cluster=${CLUSTER}`;

export const toHex = (bytes: ReadonlyUint8ArrayLike) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

type ReadonlyUint8ArrayLike = ArrayLike<number>;
