import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Firecrawl signs each webhook with HMAC-SHA256 of the raw body:
 * `X-Firecrawl-Signature: sha256=<hex>`. Compared in constant time.
 */
export function isSignedByFirecrawl(rawBody: string, header: string | null, secret: string | undefined) {
  if (!secret || !header?.startsWith("sha256=")) return false;
  const received = Buffer.from(header.slice("sha256=".length), "hex");
  const expected = createHmac("sha256", secret).update(rawBody).digest();
  return received.length === expected.length && timingSafeEqual(received, expected);
}
