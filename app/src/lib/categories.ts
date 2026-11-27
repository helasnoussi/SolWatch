// Order matters: the index is what gets stored on-chain (u8, see program constants).
export const CATEGORIES = [
  "pool_launch",
  "token_launch",
  "protocol_update",
  "governance",
  "security",
  "partnership",
  "other",
] as const;

export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_LABELS: Record<Category, string> = {
  pool_launch: "Pool launch",
  token_launch: "Token launch",
  protocol_update: "Protocol update",
  governance: "Governance",
  security: "Security",
  partnership: "Partnership",
  other: "Other",
};

export const SEVERITY_LABELS: Record<number, string> = {
  1: "Info",
  2: "Notable",
  3: "Critical",
};
