/**
 * Validator client releases (Agave, Firedancer, Jito-Solana), read through
 * GitHub's free REST API instead of Firecrawl, checked every 10 minutes by
 * /api/status-check. The last state read (tag → pre-release or not) is kept in
 * `source_snapshots`, so a new release and a pre-release promoted to a
 * recommended one are both reported, each once: a tag seen as a release stays
 * one, so a maintainer toggling the pre-release box back and forth (Jito
 * v4.5.1, 2026-12-17) does not announce the same promotion again.
 */
export const VALIDATOR_CLIENTS = [
  { url: "https://github.com/anza-xyz/agave/releases", repo: "anza-xyz/agave", name: "Agave (Anza)" },
  { url: "https://github.com/firedancer-io/firedancer/releases", repo: "firedancer-io/firedancer", name: "Firedancer" },
  {
    url: "https://github.com/jito-foundation/jito-solana/releases",
    repo: "jito-foundation/jito-solana",
    name: "Jito-Solana",
  },
] as const;

export type Release = {
  tag_name: string;
  name: string | null;
  body: string | null;
  draft: boolean;
  prerelease: boolean;
  published_at: string | null;
};

/** Tag → whether it is a pre-release: all that matters to detect a change. */
export type ReleaseState = Record<string, { prerelease: boolean }>;

/** Release notes shown to Claude per release: enough for "mandatory", "security", cluster. */
const NOTES_CHARS = 1_500;

/** Pre-release only if it never was a release before: once promoted, a tag stays a release. */
const isPrerelease = (r: Release, previous: ReleaseState | null) =>
  r.prerelease && previous?.[r.tag_name]?.prerelease !== false;

/** Pure: the published releases reduced to their tag and pre-release flag. */
export function releaseState(releases: Release[], previous: ReleaseState | null = null): ReleaseState {
  const state: ReleaseState = {};
  for (const r of releases) {
    if (!r.draft && r.published_at) state[r.tag_name] = { prerelease: isPrerelease(r, previous) };
  }
  return state;
}

const notes = (body: string | null) => {
  const text = (body ?? "")
    .replace(/\r/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return text.length > NOTES_CHARS ? `${text.slice(0, NOTES_CHARS)}…` : text;
};

/**
 * Pure: the text hashed to detect a change (tags and flags only, so edited
 * release notes do not wake the agent) and, against the previous state, the
 * releases that are new or were promoted from pre-release.
 */
export function renderReleases(
  client: string,
  releases: Release[],
  previous: ReleaseState | null,
): { markdown: string; diff: string } {
  const published = releases.filter((r) => !r.draft && r.published_at);
  const markdown = published
    .map((r) => `${r.tag_name} ${isPrerelease(r, previous) ? "pre-release" : "release"} ${r.published_at}`)
    .join("\n");

  if (!previous) {
    return { markdown, diff: `First reading of ${client} releases: nothing to compare yet.` };
  }
  const changes = published.flatMap((r) => {
    const before = previous[r.tag_name];
    const what = !before
      ? isPrerelease(r, previous)
        ? "NEW PRE-RELEASE"
        : "NEW RELEASE"
      : before.prerelease && !isPrerelease(r, previous)
        ? "PROMOTED FROM PRE-RELEASE TO RELEASE"
        : null;
    if (!what) return [];
    return [`## ${what}: ${r.name || r.tag_name} (tag ${r.tag_name}, published ${r.published_at})`, notes(r.body), ""];
  });
  return {
    markdown,
    diff: changes.length
      ? [
          `${client} validator client releases on GitHub, changes since the last check.`,
          "Validators care most about releases recommended or required for mainnet, security fixes and upgrade deadlines; pre-releases, alphas, betas and testnet-only releases are minor.",
          "",
          ...changes,
        ].join("\n")
      : `${client} releases changed, but no release was added or promoted.`,
  };
}

/** Reads the latest releases; `commit` saves them as the new reference once the change was handled. */
export async function fetchReleases(client: (typeof VALIDATOR_CLIENTS)[number]) {
  const { createSupabaseAdmin } = await import("./supabase/admin");
  const token = process.env.GITHUB_TOKEN;
  const res = await fetch(`https://api.github.com/repos/${client.repo}/releases?per_page=15`, {
    headers: {
      accept: "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      "user-agent": "SolWatch",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`${client.name} releases: HTTP ${res.status}`);
  const releases = (await res.json()) as Release[];

  const db = createSupabaseAdmin();
  const { data, error } = await db.from("source_snapshots").select("snapshot").eq("url", client.url).maybeSingle();
  if (error) throw new Error(`reading snapshot: ${error.message}`);
  const previous = (data?.snapshot as ReleaseState | undefined) ?? null;
  const next = releaseState(releases, previous);

  return {
    ...renderReleases(client.name, releases, previous),
    commit: async () => {
      const { error: e } = await db
        .from("source_snapshots")
        .upsert({ url: client.url, snapshot: next, updated_at: new Date().toISOString() });
      if (e) console.error(`${client.name} releases snapshot not saved:`, e.message);
    },
  };
}
