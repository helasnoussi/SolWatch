import type { NextConfig } from "next";

// The Content Security Policy is set per request, with a nonce, by
// src/proxy.ts (see src/lib/csp.ts). Enforced since 2026-12-16.
const securityHeaders = [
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
