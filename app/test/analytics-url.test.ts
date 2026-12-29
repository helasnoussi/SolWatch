import { describe, expect, it } from "vitest";
import { analyticsUrl } from "@/lib/analytics-url";

describe("analyticsUrl", () => {
  it("keeps utm parameters and drops everything else", () => {
    expect(
      analyticsUrl("https://sol-watch-phi.vercel.app/alerts?utm_source=x_solcommunity&token=secret&utm_medium=social"),
    ).toBe("https://sol-watch-phi.vercel.app/alerts?utm_source=x_solcommunity&utm_medium=social");
  });

  it("drops the query entirely when there is no utm parameter", () => {
    expect(analyticsUrl("https://sol-watch-phi.vercel.app/auth/confirm?code=abc")).toBe(
      "https://sol-watch-phi.vercel.app/auth/confirm",
    );
  });

  it("does not count the demo page Firecrawl renders", () => {
    expect(analyticsUrl("https://sol-watch-phi.vercel.app/demo?utm_source=x")).toBeNull();
  });
});
