import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { isSignedByFirecrawl } from "@/lib/webhook-signature";

const SECRET = "test-secret";
const body = JSON.stringify({ type: "monitor.page", data: [{ monitorId: "m1", status: "changed" }] });
const sign = (raw: string, secret = SECRET) => `sha256=${createHmac("sha256", secret).update(raw).digest("hex")}`;

describe("Firecrawl webhook signature", () => {
  it("accepts a body signed with the shared secret", () => {
    expect(isSignedByFirecrawl(body, sign(body), SECRET)).toBe(true);
  });

  it("rejects a tampered body", () => {
    expect(isSignedByFirecrawl(body.replace("m1", "m2"), sign(body), SECRET)).toBe(false);
  });

  it("rejects a signature made with another secret", () => {
    expect(isSignedByFirecrawl(body, sign(body, "attacker"), SECRET)).toBe(false);
  });

  it("rejects missing or malformed headers, and refuses everything without a secret", () => {
    expect(isSignedByFirecrawl(body, null, SECRET)).toBe(false);
    expect(isSignedByFirecrawl(body, "md5=abc", SECRET)).toBe(false);
    expect(isSignedByFirecrawl(body, "sha256=zz", SECRET)).toBe(false);
    expect(isSignedByFirecrawl(body, sign(body), undefined)).toBe(false);
  });
});
