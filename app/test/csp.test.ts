import { describe, expect, it } from "vitest";
import { newNonce, pageCsp } from "@/lib/csp";

const directive = (csp: string, name: string) => csp.split("; ").find((d) => d.startsWith(`${name} `));

describe("content security policy", () => {
  it("lets inline scripts run only with the response's nonce", () => {
    const scripts = directive(pageCsp("abc123", false), "script-src");
    expect(scripts).toContain("'nonce-abc123'");
    expect(scripts).not.toContain("'unsafe-inline'");
    expect(scripts).not.toContain("'unsafe-eval'");
  });

  it("allows eval only in development", () => {
    expect(directive(pageCsp("abc123", true), "script-src")).toContain("'unsafe-eval'");
  });

  it("keeps blob: scripts for the voice SDK's audio worklets", () => {
    expect(directive(pageCsp("abc123", false), "script-src")).toContain("blob:");
  });

  it("draws a new nonce for every response", () => {
    const a = newNonce();
    expect(a).toMatch(/^[A-Za-z0-9+/]+=*$/);
    expect(newNonce()).not.toBe(a);
  });
});
