/**
 * Solana's official status page (Atlassian Statuspage). Read through its free
 * public JSON API instead of Firecrawl: no scraping credits, so it can be
 * checked every few minutes, and it never gets a Firecrawl Monitor.
 */
export const NETWORK_STATUS_URL = "https://status.solana.com";

const INCIDENTS_API = `${NETWORK_STATUS_URL}/api/v2/incidents.json`;

/** Incidents updated this recently are shown to Claude as the change. */
const RECENT_MS = 48 * 60 * 60 * 1000;

export type StatusUpdate = { id: string; status: string; body: string; created_at: string };

export type StatusIncident = {
  id: string;
  name: string;
  status: string;
  impact: string;
  created_at: string;
  updated_at: string;
  incident_updates: StatusUpdate[];
};

export const isNetworkStatus = (url: string) => url === NETWORK_STATUS_URL;

const line = (incident: StatusIncident, update: StatusUpdate) =>
  `- ${update.created_at} · ${incident.name} (impact: ${incident.impact}) · ${update.status}: ${update.body.replace(/\s+/g, " ").trim()}`;

/**
 * Pure: the status page as text (what is hashed to detect a change) and the
 * change itself: updates of recently active incidents, newest first, those
 * posted after `since` marked NEW.
 */
export function renderNetworkStatus(
  incidents: StatusIncident[],
  since: string | null,
  now = Date.now(),
): { markdown: string; diff: string } {
  const markdown = incidents
    .slice(0, 10)
    .map((i) => [`## ${i.name} (impact: ${i.impact}, ${i.status})`, ...i.incident_updates.map((u) => line(i, u))].join("\n"))
    .join("\n\n");

  const recent = incidents
    .filter((i) => now - Date.parse(i.updated_at) < RECENT_MS)
    .flatMap((i) => i.incident_updates.map((u) => ({ i, u })))
    .sort((a, b) => b.u.created_at.localeCompare(a.u.created_at));
  if (recent.length === 0) {
    // Only old history changed (e.g. a past incident edited): nothing to report.
    return { markdown, diff: "No incident on Solana's status page was updated in the last 48 hours. Only older history changed." };
  }

  const isNew = (u: StatusUpdate) => !since || u.created_at > since;
  const diff = [
    `Solana network status (${NETWORK_STATUS_URL}), incident updates of the last 48 hours, newest first.`,
    `Report the updates marked NEW; the others are context.`,
    "",
    ...recent.map(({ i, u }) => `${isNew(u) ? "NEW " : ""}${line(i, u)}`),
  ].join("\n");
  return { markdown, diff };
}

/** Fetches the status page's incidents (most recent first, as the API returns them). */
export async function fetchNetworkStatus(since: string | null) {
  const res = await fetch(INCIDENTS_API, { signal: AbortSignal.timeout(10_000), cache: "no-store" });
  if (!res.ok) throw new Error(`status.solana.com: HTTP ${res.status}`);
  const { incidents } = (await res.json()) as { incidents: StatusIncident[] };
  return renderNetworkStatus(incidents, since);
}
