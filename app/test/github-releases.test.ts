import { describe, expect, it } from "vitest";
import { isApiSource } from "@/lib/api-sources";
import { VALIDATOR_CLIENTS, releaseState, renderReleases, type Release } from "@/lib/github-releases";
import { SUGGESTED_SOURCES, pastedSource } from "@/lib/suggested-sources";

const release = (tag: string, over: Partial<Release> = {}): Release => ({
  tag_name: tag,
  name: tag,
  body: `Notes of ${tag}`,
  draft: false,
  prerelease: false,
  published_at: "2026-12-08T21:55:58Z",
  ...over,
});

describe("validator client releases", () => {
  it("are suggested official sources read through GitHub's API, never scraped", () => {
    for (const client of VALIDATOR_CLIENTS) {
      expect(SUGGESTED_SOURCES.some((s) => s.url === client.url)).toBe(true);
      expect(isApiSource(client.url)).toBe(true);
    }
    expect(pastedSource("https://github.com/anza-xyz/agave/releases/").label).toBe("Agave releases");
  });

  it("reports a new release and a promoted pre-release with their notes", () => {
    const before = releaseState([release("v4.5.0-rc.1"), release("v5.0.0-alpha.1", { prerelease: true })]);
    const now = [
      release("v4.5.0", { body: "This is stable release recommended for general adoption." }),
      release("v4.5.0-rc.1"),
      release("v5.0.0-alpha.1", { prerelease: false }),
    ];
    const { diff } = renderReleases("Agave (Anza)", now, before);
    expect(diff).toContain("## NEW RELEASE: v4.5.0 (tag v4.5.0, published 2026-12-08T21:55:58Z)");
    expect(diff).toContain("recommended for general adoption");
    expect(diff).toContain("## PROMOTED FROM PRE-RELEASE TO RELEASE: v5.0.0-alpha.1");
    expect(diff).not.toContain("v4.5.0-rc.1 (tag");
  });

  it("flags new pre-releases and ignores drafts", () => {
    const { diff, markdown } = renderReleases(
      "Firedancer",
      [release("v27.0.0", { prerelease: true }), release("v27.1.0", { draft: true, published_at: null })],
      {},
    );
    expect(diff).toContain("## NEW PRE-RELEASE: v27.0.0");
    expect(markdown).not.toContain("v27.1.0");
  });

  it("hashes tags and flags only, so edited notes do not count as a change", () => {
    const a = renderReleases("Jito-Solana", [release("v4.5.0-jito")], null);
    const b = renderReleases("Jito-Solana", [release("v4.5.0-jito", { body: "edited" })], null);
    expect(a.markdown).toBe(b.markdown);
    expect(a.diff).toContain("First reading");
  });

  it("says when nothing was added or promoted", () => {
    const state = releaseState([release("v4.5.0")]);
    expect(renderReleases("Agave (Anza)", [release("v4.5.0")], state).diff).toBe(
      "Agave (Anza) releases changed, but no release was added or promoted.",
    );
  });

  it("truncates long notes", () => {
    const { diff } = renderReleases("Agave (Anza)", [release("v9", { body: "x".repeat(5_000) })], {});
    expect(diff).toContain(`${"x".repeat(1_500)}…`);
    expect(diff).not.toContain("x".repeat(1_501));
  });
});
