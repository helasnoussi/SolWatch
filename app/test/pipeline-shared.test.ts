import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = Record<string, unknown>;
const watchUpdates: { row: Row; ids: string[] }[] = [];
const inserted: Row[] = [];
const languages: Record<string, string> = {};
const scrapePage = vi.fn();
const analyzeChange = vi.fn();
const logAlertOnchain = vi.fn();
const translateChange = vi.fn(async () => 0);
const recentAlertsFor = vi.fn(async (): Promise<{ title: string; published_on: string | null }[]> => []);

vi.mock("@/lib/firecrawl", () => ({ scrapePage }));
vi.mock("@/lib/analyze", () => ({ analyzeChange }));
vi.mock("@/lib/solana/agent", () => ({ logAlertOnchain }));
vi.mock("@/lib/alert-translations", () => ({ translateChange }));
vi.mock("@/lib/recent-alerts", () => ({ recentAlertsFor }));
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdmin: () => ({
    from: (table: string) => ({
      update: (row: Row) => ({
        in: async (_col: string, ids: string[]) => {
          watchUpdates.push({ row, ids });
          return {};
        },
      }),
      select: () => ({
        in: async (_col: string, userIds: string[]) => ({
          data: table === "profiles" ? userIds.flatMap((id) => (languages[id] ? [{ user_id: id, language: languages[id] }] : [])) : [],
        }),
      }),
      insert: async (rows: Row[]) => {
        inserted.push(...rows);
        return { error: null };
      },
    }),
  }),
}));

const { checkUrl, publicLabel, urlTag } = await import("@/lib/pipeline");
const { sha256, toHex } = await import("@/lib/hash");

const URL = "https://solana.com/news";
const OLD = "old-snapshot";
const w = (id: string, over: Partial<{ last_content_hash: string | null; label: string; last_status: string }> = {}) => ({
  id,
  user_id: `u-${id}`,
  url: URL,
  label: `private label of ${id}`,
  last_content_hash: OLD,
  ...over,
});

const verdict = (language: string) => ({
  is_significant: true,
  already_reported: false,
  title: `title ${language}`,
  summary: `summary ${language}`,
  severity: 2,
  category: "governance",
});

describe("one analysis per URL", () => {
  beforeEach(() => {
    watchUpdates.length = 0;
    inserted.length = 0;
    for (const k of Object.keys(languages)) delete languages[k];
    vi.clearAllMocks();
    scrapePage.mockResolvedValue({ markdown: "new page", changeStatus: "changed", diff: "+news" });
    analyzeChange.mockImplementation(async ({ language }: { language: string }) => verdict(language));
    logAlertOnchain.mockImplementation(async () => ({ signature: `sig-${logAlertOnchain.mock.calls.length}` }));
  });

  it("scrapes once, analyses and proves once per language, saves one alert per watcher", async () => {
    languages["u-b"] = "fr";
    const results = await checkUrl([w("a"), w("b"), w("c")]);

    expect(scrapePage).toHaveBeenCalledTimes(1);
    expect(scrapePage).toHaveBeenCalledWith(URL, urlTag(URL));
    expect(analyzeChange.mock.calls.map(([input]) => input.language).sort()).toEqual(["English", "French"]);
    expect(logAlertOnchain).toHaveBeenCalledTimes(2);

    expect(inserted.map((r) => r.watch_id).sort()).toEqual(["a", "b", "c"]);
    const en = inserted.filter((r) => r.title === "title English");
    expect(en.map((r) => r.watch_id).sort()).toEqual(["a", "c"]);
    expect(new Set(en.map((r) => r.tx_signature)).size).toBe(1);
    expect(inserted.find((r) => r.watch_id === "b")?.tx_signature).not.toBe(en[0].tx_signature);
    expect(new Set(inserted.map((r) => r.id)).size).toBe(3);

    for (const id of ["a", "b", "c"]) expect(results.get(id)?.status).toBe("alert");
    const alertUpdates = watchUpdates.filter((u) => u.row.last_status === "alert");
    expect(alertUpdates.flatMap((u) => u.ids).sort()).toEqual(["a", "b", "c"]);
    expect(alertUpdates[0].row.last_content_hash).toBe(toHex(sha256("new page")));

    // The English alert is translated for the other languages; French readers already have theirs.
    expect(translateChange).toHaveBeenCalledTimes(1);
    const [change, native] = translateChange.mock.calls[0] as unknown as [Record<string, string>, Iterable<string>];
    expect(change).toEqual({ contentHash: toHex(sha256("new page")), title: "title English", summary: "summary English" });
    expect([...native].sort()).toEqual(["en", "fr"]);
  });

  it("never shows Claude a user's own label", async () => {
    await checkUrl([w("a")]);
    expect(analyzeChange.mock.calls[0][0].label).toBe("Solana news");
    expect(publicLabel("https://my-own-site.xyz/blog")).toBe("my-own-site.xyz");
  });

  it("only analyses the watchers that are behind", async () => {
    const current = toHex(sha256("new page"));
    const results = await checkUrl([w("new", { last_content_hash: null }), w("same", { last_content_hash: current }), w("behind")]);

    expect(results.get("new")).toEqual({ status: "baseline" });
    expect(results.get("same")).toEqual({ status: "unchanged" });
    expect(results.get("behind")?.status).toBe("alert");
    expect(inserted.map((r) => r.watch_id)).toEqual(["behind"]);
  });

  it("keeps the verdict of a monitor alert when the next check stores a fresh snapshot", async () => {
    const results = await checkUrl([
      w("skipped", { last_content_hash: null, last_status: "older post" }),
      w("new", { last_content_hash: null }),
      w("failed", { last_content_hash: null, last_status: "live analysis paused" }),
    ]);

    for (const id of ["skipped", "new", "failed"]) expect(results.get(id)).toEqual({ status: "baseline" });
    expect(analyzeChange).not.toHaveBeenCalled();
    const kept = watchUpdates.find((u) => u.ids.includes("skipped"));
    expect(kept?.ids).toEqual(["skipped"]);
    expect(kept?.row).toEqual({ last_content_hash: toHex(sha256("new page")) });
    const fresh = watchUpdates.find((u) => u.ids.includes("new"));
    expect(fresh?.ids).toEqual(["new", "failed"]);
    expect(fresh?.row.last_status).toBe("baseline");
  });

  it("does nothing more when Firecrawl saw no change, and catches up stale snapshots", async () => {
    scrapePage.mockResolvedValue({ markdown: "new page", changeStatus: "same", diff: undefined });
    const results = await checkUrl([w("a"), w("b")]);

    expect(analyzeChange).not.toHaveBeenCalled();
    expect([...results.values()]).toEqual([{ status: "unchanged" }, { status: "unchanged" }]);
    expect(watchUpdates[0].row.last_content_hash).toBe(toHex(sha256("new page")));
  });

  it("lets the English verdict decide for every language; the others only write their text", async () => {
    languages["u-b"] = "fr";
    analyzeChange.mockImplementation(async ({ language }: { language: string }) =>
      language === "French" ? { ...verdict(language), is_significant: false, severity: 3 } : verdict(language),
    );
    const results = await checkUrl([w("a"), w("b")]);

    expect(analyzeChange.mock.calls[0][0].language).toBe("English");
    expect(results.get("a")?.status).toBe("alert");
    expect(results.get("b")?.status).toBe("alert");
    expect(logAlertOnchain).toHaveBeenCalledTimes(2);
    const fr = inserted.find((r) => r.watch_id === "b");
    expect(fr?.title).toBe("title French");
    expect(fr?.severity).toBe(2);
  });

  it("alerts nobody when the lead verdict is not significant, without asking the other languages", async () => {
    languages["u-b"] = "fr";
    analyzeChange.mockImplementation(async ({ language }: { language: string }) =>
      language === "English" ? { ...verdict(language), is_significant: false } : verdict(language),
    );
    const results = await checkUrl([w("a"), w("b")]);

    expect(analyzeChange).toHaveBeenCalledTimes(1);
    expect([...results.values()]).toEqual([{ status: "insignificant" }, { status: "insignificant" }]);
    expect(logAlertOnchain).not.toHaveBeenCalled();
  });

  it("shows the agent what was reported lately and skips an item already reported", async () => {
    recentAlertsFor.mockResolvedValueOnce([{ title: "Solana 2026 Year in Review", published_on: "2026-12-28" }]);
    analyzeChange.mockImplementation(async ({ language }: { language: string }) => ({
      ...verdict(language),
      is_significant: false,
      already_reported: true,
    }));
    const results = await checkUrl([w("a"), w("b")]);

    expect(recentAlertsFor).toHaveBeenCalledWith(URL);
    expect(analyzeChange.mock.calls[0][0].recentAlerts).toEqual([
      { title: "Solana 2026 Year in Review", published_on: "2026-12-28" },
    ]);
    expect([...results.values()]).toEqual([{ status: "insignificant" }, { status: "insignificant" }]);
    expect(inserted).toEqual([]);
    expect(logAlertOnchain).not.toHaveBeenCalled();
    const update = watchUpdates.find((u) => u.row.last_status === "already reported");
    expect(update?.ids.sort()).toEqual(["a", "b"]);
  });

  it("saves no alert, proof or post when the item was published long ago", async () => {
    analyzeChange.mockImplementation(async ({ language }: { language: string }) => ({
      ...verdict(language),
      published_on: "2026-01-05",
    }));
    const results = await checkUrl([w("a"), w("b")]);

    expect([...results.values()]).toEqual([{ status: "insignificant" }, { status: "insignificant" }]);
    expect(inserted).toEqual([]);
    expect(logAlertOnchain).not.toHaveBeenCalled();
    const update = watchUpdates.find((u) => u.row.last_status === "older post");
    expect(update?.ids.sort()).toEqual(["a", "b"]);
    expect(update?.row.last_content_hash).toBe(toHex(sha256("new page")));
  });

  it("still alerts on a recent item", async () => {
    const today = new Date().toISOString().slice(0, 10);
    analyzeChange.mockImplementation(async ({ language }: { language: string }) => ({ ...verdict(language), published_on: today }));
    const results = await checkUrl([w("a")]);

    expect(results.get("a")?.status).toBe("alert");
    expect(inserted[0].published_on).toBe(today);
  });

  it("uses the monitor diff for everyone without scraping", async () => {
    const results = await checkUrl([w("a"), w("b", { last_content_hash: null })], "+diff from monitor");

    expect(scrapePage).not.toHaveBeenCalled();
    expect(analyzeChange).toHaveBeenCalledTimes(1);
    expect(results.get("b")?.status).toBe("alert");
    expect(inserted[0].content_hash).toBe(toHex(sha256("+diff from monitor")));
  });

  it("refuses watches of different URLs", async () => {
    await expect(checkUrl([w("a"), { ...w("b"), url: "https://other.example" }])).rejects.toThrow();
  });
});
