// Official Solana pages that publish announcements or governance proposals,
// offered as one-click watches in the dashboard.
export const SUGGESTED_SOURCES = [
  { label: "Solana news", url: "https://solana.com/news", kind: "Announcements" },
  { label: "Solana governance forum", url: "https://forum.solana.com/latest", kind: "Governance" },
  { label: "Jupiter research & DAO", url: "https://www.jupresear.ch/latest", kind: "Governance" },
  { label: "Jito governance forum", url: "https://forum.jito.network/latest", kind: "Governance" },
  { label: "Marinade governance forum", url: "https://forum.marinade.finance/latest", kind: "Governance" },
  { label: "Drift updates", url: "https://www.drift.trade/updates", kind: "Announcements" },
  { label: "Anza blog", url: "https://www.anza.xyz/blog", kind: "Validator client" },
  { label: "Helius blog", url: "https://www.helius.dev/blog", kind: "Infrastructure" },
] as const;
