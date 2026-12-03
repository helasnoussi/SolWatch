import {
  SolanaError,
  SOLANA_ERROR__BLOCK_HEIGHT_EXCEEDED,
  SOLANA_ERROR__FAILED_TO_SEND_TRANSACTION,
  SOLANA_ERROR__TRANSACTION_ERROR__INSUFFICIENT_FUNDS_FOR_FEE,
  SOLANA_ERROR__TRANSACTION_ERROR__MAX_LOADED_ACCOUNTS_DATA_SIZE_EXCEEDED,
} from "@solana/kit";
import { describe, expect, it, vi } from "vitest";
import { isRetryableProofError, PROOF_ATTEMPTS, withProofRetries } from "@/lib/solana/retry";

/** The error seen in production on 2026-12-03: a send failure wrapping the on-chain rejection. */
function collisionError() {
  const cause = new SolanaError(SOLANA_ERROR__TRANSACTION_ERROR__MAX_LOADED_ACCOUNTS_DATA_SIZE_EXCEEDED);
  return new SolanaError(SOLANA_ERROR__FAILED_TO_SEND_TRANSACTION, { cause, causeMessage: "" } as never);
}

const noSleep = () => Promise.resolve();

describe("on-chain proof retries", () => {
  it("retries when two alerts collided on the same Alert PDA", () => {
    expect(isRetryableProofError(collisionError())).toBe(true);
  });

  it("retries an expired blockhash", () => {
    expect(isRetryableProofError(new SolanaError(SOLANA_ERROR__BLOCK_HEIGHT_EXCEEDED, {
      currentBlockHeight: BigInt(2), lastValidBlockHeight: BigInt(1),
    }))).toBe(true);
  });

  it("does not retry other failures (empty wallet, network error)", () => {
    expect(isRetryableProofError(new SolanaError(SOLANA_ERROR__TRANSACTION_ERROR__INSUFFICIENT_FUNDS_FOR_FEE))).toBe(false);
    expect(isRetryableProofError(new Error("fetch failed"))).toBe(false);
  });

  it("writes the proof on a later try after a collision", async () => {
    const attempt = vi.fn()
      .mockRejectedValueOnce(collisionError())
      .mockResolvedValueOnce({ signature: "sig", alertPda: "pda" });
    await expect(withProofRetries(attempt, noSleep)).resolves.toEqual({ signature: "sig", alertPda: "pda" });
    expect(attempt).toHaveBeenCalledTimes(2);
  });

  it("gives up after PROOF_ATTEMPTS collisions", async () => {
    const attempt = vi.fn().mockRejectedValue(collisionError());
    await expect(withProofRetries(attempt, noSleep)).rejects.toThrow();
    expect(attempt).toHaveBeenCalledTimes(PROOF_ATTEMPTS);
  });

  it("fails at once on an error that is not retryable", async () => {
    const attempt = vi.fn().mockRejectedValue(new Error("fetch failed"));
    await expect(withProofRetries(attempt, noSleep)).rejects.toThrow("fetch failed");
    expect(attempt).toHaveBeenCalledTimes(1);
  });
});
