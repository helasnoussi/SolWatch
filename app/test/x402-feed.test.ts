import { describe, expect, it } from "vitest";
import { buildFeed, isPublicSource, parseLimit, type FeedRow } from "@/lib/x402-feed";

const ORIGIN = "https://sol-watch-phi.vercel.app";

function row(over: Partial<FeedRow>): FeedRow {
  return {
    title: "t",
    summary: "s",
    severity: 2,
    category: "governance",
    created_at: "2026-11-28T10:00:00Z",
    url_hash: "u",
    content_hash: crypto.randomUUID(),
    summary_hash: "h",
    tx_signature: "sig",
    alert_pda: "Pda111",
    source: "https://solana.com/news",
    ...over,
  };
}

describe("x402 paid feed", () => {
  it("only sells public sources", () => {
    expect(isPublicSource("https://forum.jito.network/latest", ORIGIN)).toBe(true);
    expect(isPublicSource(`${ORIGIN}/demo`, ORIGIN)).toBe(true);
    expect(isPublicSource("https://someones-private-page.xyz/blog", ORIGIN)).toBe(false);
    // Another host's /demo is not ours.
    expect(isPublicSource("https://evil.example/demo", ORIGIN)).toBe(false);
  });

  it("drops private pages, unproven alerts and duplicate changes", () => {
    const shared = "same-change";
    const feed = buildFeed(
      [
        row({ title: "public", content_hash: shared }),
        row({ title: "same change seen by a second user", content_hash: shared }),
        row({ title: "private", source: "https://my-own-watch.xyz/blog" }),
        row({ title: "not on-chain", alert_pda: null, tx_signature: null }),
        row({ title: "demo", source: `${ORIGIN}/demo` }),
      ],
      ORIGIN,
      10,
    );
    expect(feed.map((a) => a.title)).toEqual(["public", "demo"]);
  });

  it("links every alert to its on-chain proof", () => {
    const [alert] = buildFeed([row({ alert_pda: "7FZUg7kns8cz4Z5t3ifpTuxhNqiPZBkDadFbMPwY7o8Z" })], ORIGIN, 10);
    expect(alert.onchain).toEqual({
      cluster: "devnet",
      alert_pda: "7FZUg7kns8cz4Z5t3ifpTuxhNqiPZBkDadFbMPwY7o8Z",
      tx_signature: "sig",
      verify_url: `${ORIGIN}/proof/7FZUg7kns8cz4Z5t3ifpTuxhNqiPZBkDadFbMPwY7o8Z`,
    });
  });

  it("links alerts proven by an event to their transaction", () => {
    const [alert] = buildFeed([row({ alert_pda: null, tx_signature: "5Sig" })], ORIGIN, 10);
    expect(alert.onchain.verify_url).toBe(`${ORIGIN}/proof/5Sig`);
    expect(alert.onchain.alert_pda).toBeNull();
  });

  it("respects the limit and clamps ?limit=", () => {
    const rows = Array.from({ length: 20 }, () => row({}));
    expect(buildFeed(rows, ORIGIN, 3)).toHaveLength(3);
    expect(parseLimit(null)).toBe(10);
    expect(parseLimit("0")).toBe(10);
    expect(parseLimit("-5")).toBe(1);
    expect(parseLimit("1000")).toBe(50);
    expect(parseLimit("abc")).toBe(10);
  });
});
