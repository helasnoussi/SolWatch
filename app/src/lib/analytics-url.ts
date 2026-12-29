/**
 * The page-view URL sent to Vercel Analytics: only utm_* parameters are kept,
 * so campaign links stay measurable while sign-in tokens or other parameters
 * never leave the app. /demo is the page Firecrawl renders for the demo
 * monitor, not a visitor, so it is not counted (null).
 */
export function analyticsUrl(url: string): string | null {
  const parsed = new URL(url);
  if (parsed.pathname === "/demo") return null;
  const kept = new URLSearchParams();
  for (const [key, value] of parsed.searchParams) {
    if (key.startsWith("utm_")) kept.append(key, value);
  }
  const query = kept.toString();
  return `${parsed.origin}${parsed.pathname}${query ? `?${query}` : ""}`;
}
