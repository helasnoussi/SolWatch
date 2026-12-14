import { describe, expect, it } from "vitest";
import { isApiSource } from "@/lib/api-sources";
import { DISCOURSE_FORUMS, newTopics, postText, renderForum, type Topic } from "@/lib/discourse";
import { SUGGESTED_SOURCES } from "@/lib/suggested-sources";

const forum = DISCOURSE_FORUMS[0];
const topic = (id: number, created_at: string, title = `Topic ${id}`): Topic => ({
  id,
  title,
  slug: `t-${id}`,
  created_at,
});

const old = topic(1, "2026-11-01T10:00:00Z", "Welcome");
const seen = topic(2, "2026-12-11T20:56:51Z", "QuHash");
const fresh = topic(3, "2026-12-14T16:00:00Z", "SIMD-0999: Raise the CU limit");
const previous = { at: "2026-12-14T15:00:00Z", ids: [1, 2] };

describe("governance forums read through Discourse's JSON", () => {
  it("are suggested official sources, never scraped", () => {
    for (const f of DISCOURSE_FORUMS) {
      expect(SUGGESTED_SOURCES.some((s) => s.url === f.url)).toBe(true);
      expect(isApiSource(f.url)).toBe(true);
    }
  });

  it("reports only topics created since the last read", () => {
    const bumpedOld = topic(4, "2026-10-01T00:00:00Z", "Old topic with a new reply");
    expect(newTopics([bumpedOld, fresh, seen, old], previous).map((t) => t.id)).toEqual([3]);
  });

  it("shows Claude each new topic with its link and first post", () => {
    const { diff } = renderForum(forum, [fresh, seen, old], previous, { 3: "Proposal to raise the limit." });
    expect(diff).toContain(
      "## NEW TOPIC: SIMD-0999: Raise the CU limit (created 2026-12-14T16:00:00Z, https://forum.solana.com/t/t-3/3)",
    );
    expect(diff).toContain("Proposal to raise the limit.");
    expect(diff).not.toContain("QuHash");
  });

  it("hashes new topics only, so replies and bumps are not a change", () => {
    const a = renderForum(forum, [seen, old], previous);
    const b = renderForum(forum, [old, seen], previous);
    expect(a.markdown).toBe(b.markdown);
    expect(a.diff).toBe("The Solana governance forum changed, but no new topic was posted.");
  });

  it("compares nothing on the first reading", () => {
    expect(renderForum(forum, [fresh], null).diff).toContain("First reading");
  });

  it("turns post HTML into short plain text", () => {
    expect(postText("<p>Vote <b>now</b> &amp; read <a href='x'>this</a></p><p>Second</p>")).toBe(
      "Vote now & read this\nSecond",
    );
    expect(postText(`<p>${"y".repeat(2_000)}</p>`)).toHaveLength(1_201);
  });
});
