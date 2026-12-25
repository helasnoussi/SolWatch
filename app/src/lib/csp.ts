// The browser talks to Supabase (auth, realtime alert feed, voice files in
// storage) and to ElevenLabs (voice agent over a websocket).
const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin
  : "https://*.supabase.co";
const supabaseWs = supabase.replace(/^https:/, "wss:");
const elevenLabs = "https://api.elevenlabs.io wss://api.elevenlabs.io https://*.elevenlabs.io wss://*.elevenlabs.io";

/** A fresh, unguessable value for one response's CSP nonce. */
export function newNonce(): string {
  return btoa(crypto.randomUUID());
}

/**
 * Content Security Policy, set on every response by the proxy.
 *
 * Inline scripts run only with this response's nonce, which Next.js adds to
 * its own bootstrap scripts; an injected inline script cannot guess it.
 * 'strict-dynamic' is left out on purpose: it would drop 'self' and blob:,
 * and the voice SDK loads its audio worklets from blob: URLs.
 *
 * Browser wallet extensions (Brave Wallet, MetaMask) inject scripts that need
 * 'unsafe-eval'; they are blocked on SolWatch, which uses no in-page wallet.
 */
export function pageCsp(nonce: string, isDev = process.env.NODE_ENV === "development"): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' blob:${isDev ? " 'unsafe-eval'" : ""}`,
    // React sets style attributes, which nonces do not cover.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self' ${supabase} ${supabaseWs} ${elevenLabs}`,
    `media-src 'self' blob: ${supabase}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}
