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
 * cannot log it twice.
 *
 * Since record_alert (2026-12-10) concurrent alerts no longer collide on an
 * Alert PDA; they only queue on the registry write lock. What remains is an
 * expired blockhash or a failed simulation/preflight, e.g. while the RPC is
 * congested. The account-collision codes are kept for the legacy log_alert.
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
 * Runs `attempt` (which must build a fresh transaction each time) up to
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
