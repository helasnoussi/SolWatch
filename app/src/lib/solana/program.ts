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

export const explorerTx = (signature: string) =>
  `https://explorer.solana.com/tx/${signature}?cluster=${CLUSTER}`;

export const explorerAddress = (address: string) =>
  `https://explorer.solana.com/address/${address}?cluster=${CLUSTER}`;

export const toHex = (bytes: ReadonlyUint8ArrayLike) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

type ReadonlyUint8ArrayLike = ArrayLike<number>;
