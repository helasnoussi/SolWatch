// Official Solana pages that publish announcements or governance proposals,
// offered as one-click watches in the dashboard.
export const SUGGESTED_SOURCES = [
  { label: "Solana news", url: "https://solana.com/news", kind: "Announcements" },
  { label: "Solana network status", url: "https://status.solana.com", kind: "Outages & incidents" },
  {
    label: "Solana feature activations",
    url: "https://github.com/anza-xyz/agave/wiki/Feature-Gate-Tracker-Schedule",
    kind: "Protocol changes",
  },
  { label: "Solana governance forum", url: "https://forum.solana.com/latest", kind: "Governance" },
  { label: "Jito governance forum", url: "https://forum.jito.network/latest", kind: "Governance" },
  { label: "Marinade governance forum", url: "https://forum.marinade.finance/latest", kind: "Governance" },
  { label: "Pyth governance forum", url: "https://forum.pyth.network/latest", kind: "Oracle governance" },
  { label: "Drift updates", url: "https://www.drift.trade/updates", kind: "Announcements" },
  { label: "Agave releases", url: "https://github.com/anza-xyz/agave/releases", kind: "Validator client" },
  {
    label: "Firedancer releases",
    url: "https://github.com/firedancer-io/firedancer/releases",
    kind: "Validator client",
  },
  {
    label: "Jito-Solana releases",
    url: "https://github.com/jito-foundation/jito-solana/releases",
    kind: "Validator client",
  },
  { label: "Anza blog", url: "https://www.anza.xyz/blog", kind: "Validator client" },
  { label: "Helius blog", url: "https://www.helius.dev/blog", kind: "Infrastructure" },
] as const;

/**
 * Official pages no longer offered: they stopped publishing. Alerts already
 * anchored about them stay public, under the same label.
 */
const RETIRED_SOURCES = [
  // Archived in 2026 (read-only, now redirects to discuss.jup.ag).
  { label: "Jupiter research & DAO", url: "https://www.jupresear.ch/latest", kind: "Governance" },
] as const;

/** Every official page whose alerts may be shown to anyone. */
export const OFFICIAL_SOURCES = [...SUGGESTED_SOURCES, ...RETIRED_SOURCES];

/**
 * A pasted URL, matched to an official source when it is one (ignoring a
 * trailing slash), so it gets that source's name and its API reading instead
 * of a Firecrawl scrape. Other pages are named after their host.
 */
export function pastedSource(url: string): { url: string; label: string } {
  const official = OFFICIAL_SOURCES.find((s) => s.url === url.replace(/\/+$/, ""));
  return official ? { url: official.url, label: official.label } : { url, label: new URL(url).hostname };
}
