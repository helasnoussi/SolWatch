import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

// The browser talks to Supabase (auth, realtime alert feed, voice files in
// storage) and to ElevenLabs (voice agent over a websocket).
const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin
  : "https://*.supabase.co";
const supabaseWs = supabase.replace(/^https:/, "wss:");
const elevenLabs = "https://api.elevenlabs.io wss://api.elevenlabs.io https://*.elevenlabs.io wss://*.elevenlabs.io";

/**
 * Enforced since 2026-12-16, after a report-only run on the dashboard, alert
 * audio, voice agent, login and proof pages showed no violations from the app.
 * Browser wallet extensions (Brave Wallet, MetaMask) inject scripts that need
 * 'unsafe-eval'; they are blocked on SolWatch, which uses no in-page wallet.
 */
const csp = [
  "default-src 'self'",
  // Next.js inlines its bootstrap scripts; the voice SDK loads its audio
  // worklets from blob: URLs.
  `script-src 'self' 'unsafe-inline' blob:${isDev ? " 'unsafe-eval'" : ""}`,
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

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  // No SolWatch page is meant to be framed (clickjacking); also covers
  // browsers that ignore frame-ancestors.
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Proof and dashboard URLs carry ids: send only the origin to other sites.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // The voice agent needs the microphone on our own pages; nothing else does.
  {
    key: "Permissions-Policy",
    value: "microphone=(self), camera=(), geolocation=(), payment=(), usb=(), browsing-topics=()",
  },
];

const nextConfig: NextConfig = {
  // Every page depends on the session or live alerts, so render per request.
  cacheComponents: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
