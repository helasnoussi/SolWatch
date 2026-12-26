import { readFileSync } from "node:fs";
import { address } from "@solana/kit";
import { describe, expect, it } from "vitest";
import { findRegistryPda } from "@/generated/solwatch/src/generated";
import { CATEGORIES } from "@/lib/categories";
import { sha256, toHex as toHexNode } from "@/lib/hash";
import { sha256Hex } from "@/lib/sha256-web";
import {
  AGENT_REGISTRY,
  OFFICIAL_REGISTRIES,
  SOLWATCH_PROGRAM_ADDRESS,
  findAlertPda,
  toHex,
} from "@/lib/solana/program";

// Real accounts on Solana devnet, see the README "Deployments" table.
const AGENT = address("B7ZDvZfrBsX4iMt7fzVYjESie2zd6VB21iG8ohTAwo8K");
const REGISTRY = "8os4rWy1D8dsNU8Jvj3kvGGUHd8JVutPayjFP6EHLaU7";

describe("on-chain proof", () => {
  it("targets the deployed program", () => {
    expect(SOLWATCH_PROGRAM_ADDRESS).toBe("2C4pPTDk8JEYxEJbvFQwsZ3SwAyhxkHRyNEZW5wYKTKA");
  });

  it("derives the agent registry PDA that exists on devnet", async () => {
    const [registry] = await findRegistryPda({ authority: AGENT });
    expect(registry).toBe(REGISTRY);
  });

  it("only vouches for the agent registry", () => {
    expect(OFFICIAL_REGISTRIES).toEqual([REGISTRY]);
  });

  it("records alerts in the fixed registry, whatever the current agent key", () => {
    expect(AGENT_REGISTRY).toBe(REGISTRY);
  });

  it("derives Alert PDAs that exist on devnet (index 1 and 14)", async () => {
    expect(await findAlertPda(address(REGISTRY), BigInt(1))).toBe("DGH4NSiiXdZba8KyheXNThzZWu7VzUqjiBtBxaV4TG8s");
    expect(await findAlertPda(address(REGISTRY), BigInt(14))).toBe("7FZUg7kns8cz4Z5t3ifpTuxhNqiPZBkDadFbMPwY7o8Z");
  });

  it("hashes the watched URL exactly like Alert #14 stores it on-chain", () => {
    expect(toHexNode(sha256("https://sol-watch-phi.vercel.app/demo"))).toBe(
      "0c0ccd63d68b07bea29eb58498860c4706fc497fb165964912c4d2f64fb0a239",
    );
  });

  it("gives the same hash in the browser verifier as in the agent", async () => {
    const texts = ["", "Quillfern pauses its SOL/USDC pool.", "Équipe déjà prête: 50 000 USDC 🚀"];
    for (const text of texts) {
      expect(await sha256Hex(text)).toBe(toHexNode(sha256(text)));
      expect(toHex(sha256(text))).toBe(toHexNode(sha256(text)));
    }
  });

  it("detects a single changed character", async () => {
    expect(await sha256Hex("Voting closes in 72 hours.")).not.toBe(await sha256Hex("Voting closes in 73 hours."));
  });

  it("keeps the category list in sync with the Rust program", () => {
    const rust = readFileSync(new URL("../../program/programs/solwatch/src/constants.rs", import.meta.url), "utf8");
    const count = Number(rust.match(/CATEGORY_COUNT: u8 = (\d+)/)?.[1]);
    expect(CATEGORIES.length).toBe(count);
  });
});
