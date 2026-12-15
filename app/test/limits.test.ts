import { describe, expect, it } from "vitest";
import { MAX_OWN_PAGES, MAX_WATCHES, canAddWatch, isOwnPage, ownPagesAllowed, watchRoom } from "@/lib/limits";
import { SUGGESTED_SOURCES } from "@/lib/suggested-sources";

const official = SUGGESTED_SOURCES.map((s) => s.url);
const own = (n: number) => Array.from({ length: n }, (_, i) => `https://example${i}.com/blog`);

describe("pages per account", () => {
  it("lets an account follow every suggested source", () => {
    expect(official.length).toBeLessThanOrEqual(MAX_WATCHES);
  });

  it("tells official sources from pages of one's own", () => {
    expect(isOwnPage(official[0])).toBe(false);
    expect(isOwnPage("https://example.com/blog")).toBe(true);
  });

  it("allows up to 5 own pages, then only official sources", () => {
    const urls = own(MAX_OWN_PAGES);
    expect(watchRoom(urls)).toEqual({ full: false, ownFull: true });
    expect(canAddWatch(urls, "https://another.com/news")).toBe(false);
    expect(canAddWatch(urls, official[0])).toBe(true);
    expect(canAddWatch(own(MAX_OWN_PAGES - 1), "https://another.com/news")).toBe(true);
  });

  it("stops at one page per suggested source in total, official ones included", () => {
    const urls = [...official, ...own(MAX_WATCHES - official.length)];
    expect(watchRoom(urls).full).toBe(true);
    expect(canAddWatch(urls.slice(1), urls[0])).toBe(true);
    expect(canAddWatch(urls, official[0])).toBe(false);
  });

  it("gives guest accounts official sources only", () => {
    expect(ownPagesAllowed(true)).toBe(0);
    expect(watchRoom([], true)).toEqual({ full: false, ownFull: true });
    expect(canAddWatch([], "https://example.com/blog", true)).toBe(false);
    expect(canAddWatch([], official[0], true)).toBe(true);
    expect(canAddWatch([], "https://example.com/blog", false)).toBe(true);
  });
});
