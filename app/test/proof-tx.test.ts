import { address, getBase58Decoder, getBase64Decoder, type Address, type ReadonlyUint8Array } from "@solana/kit";
import { describe, expect, it } from "vitest";
import {
  getAlertRecordedEventEncoder,
  getLogAlertInstructionDataEncoder,
  getRecordAlertInstructionDataEncoder,
} from "@/generated/solwatch/src/generated";
import { SOLWATCH_PROGRAM_ADDRESS } from "@/lib/solana/program";
import { parseRecordAlertTransaction, type JsonTransaction } from "@/lib/solana/proof";

const AGENT = "B7ZDvZfrBsX4iMt7fzVYjESie2zd6VB21iG8ohTAwo8K";
const REGISTRY: Address = address("8os4rWy1D8dsNU8Jvj3kvGGUHd8JVutPayjFP6EHLaU7");
const OTHER_REGISTRY = address("5tebgBaPjg8AxrbtsJvZLEVbh7Tq8kzmy7SYmYAD9774");

const args = {
  urlHash: new Uint8Array(32).fill(1),
  contentHash: new Uint8Array(32).fill(2),
  summaryHash: new Uint8Array(32).fill(3),
  severity: 3,
  category: 4,
};

const base58 = (bytes: ReadonlyUint8Array) => getBase58Decoder().decode(bytes);

function eventLog(over: { registry?: Address; summaryHash?: Uint8Array } = {}) {
  const bytes = getAlertRecordedEventEncoder().encode({
    registry: over.registry ?? REGISTRY,
    index: BigInt(42),
    urlHash: args.urlHash,
    contentHash: args.contentHash,
    summaryHash: over.summaryHash ?? args.summaryHash,
    severity: args.severity,
    category: args.category,
    loggedAt: BigInt(1_796_900_000),
  });
  return `Program data: ${getBase64Decoder().decode(bytes)}`;
}

function tx(
  over: { err?: unknown; logs?: string[]; data?: string; program?: string; registry?: Address } = {},
): JsonTransaction {
  return {
    blockTime: 1_796_900_005,
    meta: { err: over.err ?? null, logMessages: over.logs ?? [eventLog({ registry: over.registry })] },
    transaction: {
      message: {
        accountKeys: [AGENT, over.registry ?? REGISTRY, over.program ?? SOLWATCH_PROGRAM_ADDRESS],
        instructions: [
          {
            programIdIndex: 2,
            accounts: [0, 1],
            data: over.data ?? base58(getRecordAlertInstructionDataEncoder().encode({ args })),
          },
        ],
      },
    },
  };
}

describe("proof from a record_alert transaction", () => {
  it("reads the hashes from the instruction and the index and clock from the event", () => {
    const proof = parseRecordAlertTransaction(tx());
    expect(proof).toMatchObject({
      kind: "transaction",
      registry: REGISTRY,
      index: BigInt(42),
      severity: 3,
      category: 4,
    });
    expect(proof?.loggedAt.getTime()).toBe(1_796_900_000_000);
    expect(proof?.summaryHash).toEqual(args.summaryHash);
    expect(proof?.contentHash).toEqual(args.contentHash);
  });

  it("falls back to the block time when the event is missing or belongs to another alert", () => {
    for (const logs of [[], [eventLog({ registry: OTHER_REGISTRY })], [eventLog({ summaryHash: new Uint8Array(32) })]]) {
      const proof = parseRecordAlertTransaction(tx({ logs }));
      expect(proof?.index).toBeNull();
      expect(proof?.loggedAt.getTime()).toBe(1_796_900_005_000);
    }
  });

  it("rejects failed transactions, other programs and other instructions", () => {
    expect(parseRecordAlertTransaction(tx({ err: { InstructionError: [0, "Custom"] } }))).toBeNull();
    expect(parseRecordAlertTransaction(tx({ program: "11111111111111111111111111111111" }))).toBeNull();
    const legacy = base58(getLogAlertInstructionDataEncoder().encode({ args }));
    expect(parseRecordAlertTransaction(tx({ data: legacy }))).toBeNull();
  });

  it("rejects an alert recorded in someone else's registry", () => {
    // Anyone can create a registry and record_alert into it: the transaction
    // succeeds on-chain, but it is not a SolWatch proof.
    expect(parseRecordAlertTransaction(tx({ registry: OTHER_REGISTRY }))).toBeNull();
  });
});
