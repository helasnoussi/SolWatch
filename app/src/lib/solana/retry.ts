import {
  isSolanaError,
  SOLANA_ERROR__BLOCK_HEIGHT_EXCEEDED,
  SOLANA_ERROR__JSON_RPC__SERVER_ERROR_SEND_TRANSACTION_PREFLIGHT_FAILURE,
  SOLANA_ERROR__TRANSACTION__FAILED_WHEN_SIMULATING_TO_ESTIMATE_COMPUTE_LIMIT,
  SOLANA_ERROR__TRANSACTION__FAILED_WHEN_SIMULATING_TO_ESTIMATE_RESOURCE_LIMITS,
  SOLANA_ERROR__TRANSACTION_ERROR__ACCOUNT_IN_USE,
  SOLANA_ERROR__TRANSACTION_ERROR__MAX_LOADED_ACCOUNTS_DATA_SIZE_EXCEEDED,
} from "@solana/kit";

/**
 * Errors after which the alert was certainly NOT written, so trying again
 * with a fresh alert index cannot log it twice.
 *
 * The usual one: several alerts are proven at the same moment (one page change,
 * many users watching it). They all read the same registry index and target the
 * same Alert PDA. The first one creates it; the others are rejected, either in
 * simulation (account already in use) or on-chain with
 * MaxLoadedAccountsDataSizeExceeded, because the data size limit was measured
 * while that PDA was still empty.
 *
 * A timeout while waiting for confirmation is deliberately not here: that
 * transaction may have landed.
 */
const RETRYABLE_CODES = [
  SOLANA_ERROR__TRANSACTION_ERROR__MAX_LOADED_ACCOUNTS_DATA_SIZE_EXCEEDED,
  SOLANA_ERROR__TRANSACTION_ERROR__ACCOUNT_IN_USE,
  SOLANA_ERROR__TRANSACTION__FAILED_WHEN_SIMULATING_TO_ESTIMATE_RESOURCE_LIMITS,
  SOLANA_ERROR__TRANSACTION__FAILED_WHEN_SIMULATING_TO_ESTIMATE_COMPUTE_LIMIT,
  SOLANA_ERROR__JSON_RPC__SERVER_ERROR_SEND_TRANSACTION_PREFLIGHT_FAILURE,
  SOLANA_ERROR__BLOCK_HEIGHT_EXCEEDED,
] as const;

/** True when `error`, or any error it wraps, means the transaction did not write the alert. */
export function isRetryableProofError(error: unknown): boolean {
  const seen = new Set<unknown>();
  let current: unknown = error;
  while (current != null && !seen.has(current)) {
    seen.add(current);
    if (RETRYABLE_CODES.some((code) => isSolanaError(current, code))) return true;
    const e = current as { cause?: unknown; context?: { cause?: unknown } };
    current = e.cause ?? e.context?.cause;
  }
  return false;
}

export const PROOF_ATTEMPTS = 4;

/**
 * Runs `attempt` (which must read the registry index itself) up to
 * PROOF_ATTEMPTS times, waiting a short random delay between tries so the
 * concurrent writers spread out.
 */
export async function withProofRetries<T>(
  attempt: () => Promise<T>,
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await attempt();
    } catch (error) {
      if (i >= PROOF_ATTEMPTS || !isRetryableProofError(error)) throw error;
      await sleep(400 * i + Math.floor(Math.random() * 800));
    }
  }
}
