import { DISCOURSE_FORUMS, fetchForum } from "./discourse";
import { FEATURE_GATES_URL, fetchFeatureGates } from "./feature-gates";
import { VALIDATOR_CLIENTS, fetchReleases } from "./github-releases";
import { NETWORK_STATUS_URL, fetchNetworkStatus } from "./network-status";

/** What the agent analyses for a source read through an API instead of a scrape. */
export type ApiRead = { markdown: string; diff: string; commit?: () => Promise<void> };

/**
 * Official sources read through a free public API, checked every 10 minutes by
 * /api/status-check. They never get a Firecrawl Monitor.
 * `since`: the oldest last check among the watchers, null if one never ran.
 */
const API_SOURCES: Record<string, (since: string | null) => Promise<ApiRead>> = {
  [NETWORK_STATUS_URL]: fetchNetworkStatus,
  [FEATURE_GATES_URL]: () => fetchFeatureGates(),
  ...Object.fromEntries(VALIDATOR_CLIENTS.map((client) => [client.url, () => fetchReleases(client)])),
  ...Object.fromEntries(DISCOURSE_FORUMS.map((forum) => [forum.url, () => fetchForum(forum)])),
};

export const API_SOURCE_URLS = Object.keys(API_SOURCES);

export const isApiSource = (url: string) => url in API_SOURCES;

export const readApiSource = (url: string, since: string | null) => API_SOURCES[url](since);
