import { describe, expect, it } from "vitest";
import {
  applyTranslations,
  isOfficialSource,
  missingTranslations,
  pickPublicAlerts,
  type PublicAlertRow,
} from "@/lib/public-alerts";

function row(over: Partial<PublicAlertRow>): PublicAlertRow {
  return {
    title: "t",
    summary: "s",
    severity: 2,
    category: "governance",
    created_at: "2026-12-11T10:00:00Z",
    content_hash: crypto.randomUUID(),
    tx_signature: "sig",
    alert_pda: null,
    source: "https://solana.com/news",
    language: "en",
    ...over,
  };
}

describe("public alerts page", () => {
  it("shows official sources only, never the demo blog or a user's own pages", () => {
    const alerts = pickPublicAlerts(
      [
        row({ title: "official" }),
        row({ title: "demo", source: "https://sol-watch-phi.vercel.app/demo" }),
        row({ title: "private", source: "https://someones-private-page.xyz/blog" }),
      ],
      10,
    );
    expect(alerts.map((a) => a.title)).toEqual(["official"]);
    expect(isOfficialSource("https://sol-watch-phi.vercel.app/demo")).toBe(false);
  });

  it("skips alerts without an on-chain proof", () => {
    expect(pickPublicAlerts([row({ tx_signature: null, alert_pda: null })], 10)).toEqual([]);
  });

  it("lists each change once, in English when a watcher reads English", () => {
    const alerts = pickPublicAlerts(
      [
        row({ content_hash: "c1", title: "Bonjour", language: "fr", tx_signature: "sig-fr" }),
        row({ content_hash: "c1", title: "Hello", language: "en", tx_signature: "sig-en" }),
        row({ content_hash: "c2", title: "Hola", language: "es" }),
      ],
      10,
    );
    expect(alerts.map((a) => [a.title, a.language])).toEqual([
      ["Hello", "en"],
      ["Hola", "es"],
    ]);
    expect(alerts[0].proof).toBe("/proof/sig-en");
  });

  it("prefers the reader's language when a watcher reads it, else English", () => {
    const rows = [
      row({ content_hash: "c1", title: "Hello", language: "en", tx_signature: "sig-en" }),
      row({ content_hash: "c1", title: "Bonjour", language: "fr", tx_signature: "sig-fr" }),
      row({ content_hash: "c2", title: "Hi", language: "en" }),
      row({ content_hash: "c2", title: "Hola", language: "es" }),
    ];
    const alerts = pickPublicAlerts(rows, 10, "fr");
    expect(alerts.map((a) => [a.title, a.language])).toEqual([
      ["Bonjour", "fr"],
      ["Hi", "en"],
    ]);
    expect(alerts[0].proof).toBe("/proof/sig-fr");
    expect(alerts[0].contentHash).toBe("c1");
  });

  it("puts the newest first and respects the limit", () => {
    const alerts = pickPublicAlerts(
      [
        row({ title: "old", created_at: "2026-12-01T00:00:00Z" }),
        row({ title: "new", created_at: "2026-12-11T00:00:00Z" }),
        row({ title: "mid", created_at: "2026-12-05T00:00:00Z" }),
      ],
      2,
    );
    expect(alerts.map((a) => a.title)).toEqual(["new", "mid"]);
  });

  it("marks an alert about an old post", () => {
    const [old, fresh, undated] = pickPublicAlerts(
      [
        row({ title: "old", published_on: "2026-10-01", created_at: "2026-12-11T10:00:00Z" }),
        row({ title: "fresh", published_on: "2026-12-10", created_at: "2026-12-10T10:00:00Z" }),
        row({ title: "undated", created_at: "2026-12-09T10:00:00Z" }),
      ],
      10,
    );
    expect(old.published).toEqual({ on: "Oct 1, 2026", older: true });
    expect(fresh.published).toEqual({ on: "Dec 10, 2026", older: false });
    expect(undated.published).toBeNull();
  });

  it("names the source with its label and exposes nothing about watchers", () => {
    const [a] = pickPublicAlerts([row({ source: "https://www.drift.trade/updates" })], 10);
    expect(a.source).toEqual({ url: "https://www.drift.trade/updates", label: "Drift updates" });
    expect(Object.keys(a).sort()).toEqual(
      ["category", "contentHash", "detectedAt", "language", "proof", "published", "severity", "source", "summary", "title"].sort(),
    );
  });
});

describe("retired official sources", () => {
  it("are no longer suggested, but their past alerts stay public", async () => {
    const { SUGGESTED_SOURCES } = await import("@/lib/suggested-sources");
    const jupiter: string = "https://www.jupresear.ch/latest";
    expect(SUGGESTED_SOURCES.some((s) => (s.url as string) === jupiter)).toBe(false);
    const [a] = pickPublicAlerts([row({ source: jupiter })], 10);
    expect(a.source.label).toBe("Jupiter research & DAO");
  });
});

describe("translated public alerts", () => {
  const t = (content_hash: string, language: string) => ({ content_hash, language, title: `T ${language}`, summary: `S ${language}` });

  it("shows the translation where no watcher reads the language, and keeps the proof of the original", () => {
    const rows = [row({ content_hash: "c1" }), row({ content_hash: "c2", created_at: "2026-12-11T09:00:00Z" })];
    const [first, second] = applyTranslations(pickPublicAlerts(rows, 10, "fr"), [t("c1", "fr"), t("c2", "es")], "fr");
    expect(first).toMatchObject({ title: "T fr", summary: "S fr", language: "fr", translatedFrom: "en" });
    expect(first.proof).toBe(pickPublicAlerts(rows, 10)[0].proof);
    // No French translation of c2 yet: the English original stays.
    expect(second).toMatchObject({ title: "t", language: "en" });
    expect(second.translatedFrom).toBeUndefined();
  });

  it("prefers the version a watcher got natively over a translation", () => {
    const rows = [row({ content_hash: "c1", title: "natif", language: "fr" }), row({ content_hash: "c1" })];
    const [a] = applyTranslations(pickPublicAlerts(rows, 10, "fr"), [t("c1", "fr")], "fr");
    expect(a).toMatchObject({ title: "natif", language: "fr" });
    expect(a.translatedFrom).toBeUndefined();
  });

  it("translates English alerts (older posts too, /alerts lists them) only into the languages still missing", () => {
    const rows = [
      row({ content_hash: "c1" }),
      row({ content_hash: "c1", language: "fr" }),
      row({ content_hash: "old", published_on: "2026-01-01", created_at: "2026-12-11T08:00:00Z" }),
    ];
    const missing = missingTranslations(rows, pickPublicAlerts(rows, 10), [t("c1", "es")], ["fr", "es", "de"]);
    expect(missing.map((m) => `${m.alert.contentHash}:${m.language}`)).toEqual([
      "c1:de",
      "old:fr",
      "old:es",
      "old:de",
    ]);
  });
});
