import { describe, expect, it } from "vitest";
import { pastedSource } from "@/lib/suggested-sources";

describe("pasted URL of an official source", () => {
  it("gets the official name", () => {
    expect(pastedSource("https://status.solana.com")).toEqual({
      url: "https://status.solana.com",
      label: "Solana network status",
    });
    expect(pastedSource("https://github.com/anza-xyz/agave/wiki/Feature-Gate-Tracker-Schedule").label).toBe(
      "Solana feature activations",
    );
  });

  it("is matched despite a trailing slash, so it keeps its API reading", () => {
    expect(pastedSource("https://status.solana.com/").url).toBe("https://status.solana.com");
  });

  it("leaves other pages as they are, named after their host", () => {
    expect(pastedSource("https://example.com/blog/")).toEqual({ url: "https://example.com/blog/", label: "example.com" });
  });
});
