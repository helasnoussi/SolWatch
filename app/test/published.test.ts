import { describe, expect, it } from "vitest";
import { formatPublished, isOlderPost, publicationDate } from "@/lib/published";

const now = new Date("2026-12-11T12:00:00Z");

describe("publication date of an alert's item", () => {
  it("keeps a real past date", () => {
    expect(publicationDate("2026-10-01", now)).toBe("2026-10-01");
    expect(publicationDate("2026-12-11", now)).toBe("2026-12-11");
  });

  it("drops missing, malformed, impossible or future dates", () => {
    expect(publicationDate(null, now)).toBeNull();
    expect(publicationDate("October 1", now)).toBeNull();
    expect(publicationDate("2026-02-30", now)).toBeNull();
    expect(publicationDate("2027-03-31", now)).toBeNull();
  });

  it("flags items published more than 7 days before detection", () => {
    expect(isOlderPost("2026-10-01", "2026-12-11T10:37:44Z")).toBe(true);
    expect(isOlderPost("2026-12-03", "2026-12-11T10:37:34Z")).toBe(true);
    expect(isOlderPost("2026-12-08", "2026-12-11T10:37:34Z")).toBe(false);
    expect(isOlderPost(null, "2026-12-11T10:37:34Z")).toBe(false);
  });

  it("formats the date the same everywhere", () => {
    expect(formatPublished("2026-10-01")).toBe("Oct 1, 2026");
  });
});
