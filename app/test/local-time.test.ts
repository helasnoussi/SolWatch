import { describe, expect, it } from "vitest";
import { formatUtc } from "@/components/local-time";

describe("server-side dates", () => {
  it("renders UTC whatever the server time zone", () => {
    expect(formatUtc("2026-12-16T18:40:38.000Z")).toBe("Dec 16, 2026, 18:40 UTC");
    expect(formatUtc("2026-01-02T00:05:00.000Z")).toBe("Jan 2, 2026, 00:05 UTC");
  });
});
