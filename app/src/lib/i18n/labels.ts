// Translated labels for values stored in English or as codes (severity,
// category, source kind, a page's last status). Safe in client components.
import type { Category } from "../categories";
import type { DashboardText, DashboardTextKey } from "./dashboard";

const CATEGORY_KEYS: Record<Category, DashboardTextKey> = {
  pool_launch: "categoryPoolLaunch",
  token_launch: "categoryTokenLaunch",
  protocol_update: "categoryProtocolUpdate",
  governance: "categoryGovernance",
  security: "categorySecurity",
  partnership: "categoryPartnership",
  other: "categoryOther",
};

export const KIND_KEYS: Record<string, DashboardTextKey> = {
  Announcements: "kindAnnouncements",
  Governance: "kindGovernance",
  Infrastructure: "kindInfrastructure",
  "Oracle governance": "kindOracleGovernance",
  "Outages & incidents": "kindOutages",
  "Protocol changes": "kindProtocolChanges",
  "Validator client": "kindValidatorClient",
};

const STATUS_KEYS: Record<string, DashboardTextKey> = {
  alert: "statusAlert",
  baseline: "statusBaseline",
  unchanged: "statusUnchanged",
  insignificant: "statusInsignificant",
  "older post": "statusOlderPost",
  "already reported": "statusAlreadyReported",
  error: "statusError",
};

export const severityLabel = (t: DashboardText, severity: number) =>
  t[`severity${severity}` as DashboardTextKey] ?? String(severity);

export const categoryLabel = (t: DashboardText, category: string) =>
  category in CATEGORY_KEYS ? t[CATEGORY_KEYS[category as Category]] : category;

export const kindLabel = (t: DashboardText, kind: string) => (KIND_KEYS[kind] ? t[KIND_KEYS[kind]] : kind);

/** A page's last status as saved by the agent ("baseline", "older post"…); unknown ones stay as they are. */
export const statusLabel = (t: DashboardText, status: string | null) =>
  status && STATUS_KEYS[status] ? t[STATUS_KEYS[status]] : status;
