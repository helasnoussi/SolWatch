import { describe, expect, it } from "vitest";
import { DASHBOARD_TEXT, dashboardText, type DashboardTextKey } from "@/lib/i18n/dashboard";
import translations from "@/lib/i18n/dashboard-text.json";
import { fill, placeholders } from "@/lib/i18n/fill";
import { KIND_KEYS, categoryLabel, severityLabel, statusLabel } from "@/lib/i18n/labels";
import { LANGUAGES } from "@/lib/languages";
import { SUGGESTED_SOURCES } from "@/lib/suggested-sources";

describe("dashboard text", () => {
  it("has every alert language, with the same keys and placeholders as English", () => {
    for (const code of Object.keys(LANGUAGES).filter((l) => l !== "en")) {
      const own = (translations as Record<string, Record<string, string>>)[code];
      expect(own, code).toBeDefined();
      for (const [key, text] of Object.entries(own)) {
        expect(key in DASHBOARD_TEXT, `${code}.${key} is not an English key`).toBe(true);
        expect(placeholders(text), `${code}.${key}`).toEqual(placeholders(DASHBOARD_TEXT[key as DashboardTextKey]));
      }
    }
  });

  it("falls back to English for a missing language or key, and fills in the limits", () => {
    const t = dashboardText("xx");
    expect(t.checkNow).toBe("Check now");
    expect(t.limitOwn).toMatch(/^You already watch 5 pages of your own/);
    expect(t.dailyLimit).not.toContain("{n}");
  });

  it("fills placeholders and leaves unknown ones", () => {
    expect(fill("Older post · {date} {x}", { date: "Oct 1" })).toBe("Older post · Oct 1 {x}");
  });

  it("labels every severity, category, source kind and status it knows", () => {
    const t = dashboardText("en");
    expect([1, 2, 3].map((s) => severityLabel(t, s))).toEqual(["Info", "Notable", "Critical"]);
    expect(categoryLabel(t, "protocol_update")).toBe("Protocol update");
    expect(categoryLabel(t, "unknown")).toBe("unknown");
    for (const s of SUGGESTED_SOURCES) expect(KIND_KEYS[s.kind], s.kind).toBeDefined();
    expect(statusLabel(t, "baseline")).toBe("first snapshot");
    expect(statusLabel(t, "something new")).toBe("something new");
  });
});
