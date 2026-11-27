import "server-only";
import Firecrawl from "@mendable/firecrawl-js";

let client: Firecrawl | undefined;

export type PageSnapshot = {
  markdown: string;
  /** Firecrawl change tracking: "new" | "same" | "changed" | "removed" */
  changeStatus: string | undefined;
  /** git-style diff against the previous scrape with the same tag */
  diff: string | undefined;
};

/**
 * Scrapes the main content of a page and asks Firecrawl to compare it with the
 * previous scrape that used the same tag (one tag per watch).
 */
export async function scrapePage(url: string, tag: string): Promise<PageSnapshot> {
  client ??= new Firecrawl({ apiKey: process.env.FIRECRAWL_API_KEY });
  const doc = await client.scrape(url, {
    formats: ["markdown", { type: "changeTracking", modes: ["git-diff"], tag }],
    onlyMainContent: true,
    maxAge: 0,
  });
  const tracking = (doc as { changeTracking?: { changeStatus?: string; diff?: { text?: string } } })
    .changeTracking;
  return {
    markdown: doc.markdown ?? "",
    changeStatus: tracking?.changeStatus,
    diff: tracking?.diff?.text,
  };
}
