// Reads one alert proof back from Solana, whatever way it was logged.
import {
  containsBytes,
  getBase58Encoder,
  getBase64Encoder,
  isAddress,
  isSignature,
  signature as toSignature,
  type Address,
  type ReadonlyUint8Array,
  type Rpc,
  type SolanaRpcApi,
} from "@solana/kit";
import {
  ALERT_RECORDED_EVENT_DISCRIMINATOR,
  RECORD_ALERT_DISCRIMINATOR,
  fetchMaybeAlert,
  getAlertRecordedEventDecoder,
  getRecordAlertInstructionDataDecoder,
} from "@/generated/solwatch/src/generated";
import { SOLWATCH_PROGRAM_ADDRESS, isOfficialRegistry } from "./program";

export type Proof = {
  /** "account": legacy Alert PDA; "transaction": AlertRecorded event. */
  kind: "account" | "transaction";
  registry: Address;
  /** Position in the registry; unknown only if the event log was truncated. */
  index: bigint | null;
  loggedAt: Date;
  severity: number;
  category: number;
  urlHash: ReadonlyUint8Array;
  contentHash: ReadonlyUint8Array;
  summaryHash: ReadonlyUint8Array;
};

/**
 * `id` is an Alert account address (legacy) or a transaction signature.
 * Returns null unless the alert was written to an official SolWatch registry:
 * anyone can create their own registry in the program and record anything.
 */
export async function loadProof(rpc: Rpc<SolanaRpcApi>, id: string): Promise<Proof | null> {
  if (isAddress(id)) {
    const account = await fetchMaybeAlert(rpc, id);
    if (!account.exists || account.programAddress !== SOLWATCH_PROGRAM_ADDRESS) return null;
    if (!isOfficialRegistry(account.data.registry)) return null;
    const a = account.data;
    return {
      kind: "account",
      registry: a.registry,
      index: a.index,
      loggedAt: new Date(Number(a.loggedAt) * 1000),
      severity: a.severity,
      category: a.category,
      urlHash: a.urlHash,
      contentHash: a.contentHash,
      summaryHash: a.summaryHash,
    };
  }
  if (isSignature(id)) {
    const tx = await rpc
      .getTransaction(toSignature(id), {
        encoding: "json",
        maxSupportedTransactionVersion: 1,
        commitment: "confirmed",
      })
      .send();
    return tx ? parseRecordAlertTransaction(tx) : null;
  }
  return null;
}

/** The subset of a `getTransaction` (json encoding) response we rely on. */
export type JsonTransaction = {
  blockTime: bigint | number | null;
  meta: { err: unknown; logMessages?: readonly string[] | null } | null;
  transaction: {
    message: {
      accountKeys: readonly string[];
      instructions: readonly { programIdIndex: number; accounts: readonly number[]; data: string }[];
    };
  };
};

/**
 * Extracts the record_alert call of a successful transaction. The program only
 * accepts it when signed by the registry authority, so a successful call to an
 * official registry is the proof; the event adds the index and the on-chain clock.
 */
export function parseRecordAlertTransaction(tx: JsonTransaction): Proof | null {
  if (!tx.meta || tx.meta.err != null) return null;
  const { accountKeys, instructions } = tx.transaction.message;

  for (const ix of instructions) {
    if (accountKeys[ix.programIdIndex] !== SOLWATCH_PROGRAM_ADDRESS) continue;
    const data = getBase58Encoder().encode(ix.data);
    if (!containsBytes(data, RECORD_ALERT_DISCRIMINATOR, 0)) continue;

    const args = getRecordAlertInstructionDataDecoder().decode(data).args;
    const registry = accountKeys[ix.accounts[1]] as Address;
    if (!isOfficialRegistry(registry)) continue;
    const event = findEvent(tx.meta.logMessages ?? [], registry, args.summaryHash);
    const loggedAt = event?.loggedAt ?? (tx.blockTime == null ? null : BigInt(tx.blockTime));
    if (loggedAt == null) return null;

    return {
      kind: "transaction",
      registry,
      index: event?.index ?? null,
      loggedAt: new Date(Number(loggedAt) * 1000),
      severity: args.severity,
      category: args.category,
      urlHash: args.urlHash,
      contentHash: args.contentHash,
      summaryHash: args.summaryHash,
    };
  }
  return null;
}

function findEvent(logs: readonly string[], registry: Address, summaryHash: ReadonlyUint8Array) {
  for (const line of logs) {
    if (!line.startsWith("Program data: ")) continue;
    const bytes = getBase64Encoder().encode(line.slice("Program data: ".length));
    if (!containsBytes(bytes, ALERT_RECORDED_EVENT_DISCRIMINATOR, 0)) continue;
    const event = getAlertRecordedEventDecoder().decode(bytes);
    if (event.registry === registry && containsBytes(event.summaryHash, summaryHash, 0)) return event;
  }
  return null;
}
