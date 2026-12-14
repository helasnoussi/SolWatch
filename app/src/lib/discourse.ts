/**
 * Governance forums running Discourse (Solana, Jito, Marinade, Pyth), read through
 * Discourse's free JSON instead of Firecrawl, checked every 10 minutes by
 * /api/status-check. Only new topics count: replies that bump an old topic do
 * not wake the agent. The last state read (when, and which topics) is kept in
 * `source_snapshots`.
 */
export const DISCOURSE_FORUMS = [
  { url: "https://forum.solana.com/latest", name: "Solana governance forum" },
  { url: "https://forum.jito.network/latest", name: "Jito governance forum" },
  { url: "https://forum.marinade.finance/latest", name: "Marinade governance forum" },
  { url: "https://forum.pyth.network/latest", name: "Pyth governance forum" },
] as const;

export type Topic = { id: number; title: string; slug: string; created_at: string; pinned?: boolean };

/** When the forum was last read and the topics seen then. */
export type ForumState = { at: string; ids: number[] };

/** First post shown to Claude per new topic: enough to judge it. */
const EXCERPT_CHARS = 1_200;

/** A topic created this long before the last read and unseen then still counts (clock skew, slow indexing). */
const MARGIN_MS = 60 * 60 * 1000;

const origin = (url: string) => new URL(url).origin;

/** Pure: the 30 most recently created topics, newest first (what is hashed: new topics only). */
export function recentTopics(topics: Topic[]): Topic[] {
  return [...topics].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 30);
}

/** Pure: topics created since the last read that were not seen then. */
export function newTopics(topics: Topic[], previous: ForumState | null): Topic[] {
  if (!previous) return [];
  const since = Date.parse(previous.at) - MARGIN_MS;
  return recentTopics(topics).filter((t) => !previous.ids.includes(t.id) && Date.parse(t.created_at) > since);
}

/** Pure: Discourse's post HTML as plain text. */
export function postText(html: string): string {
  const text = html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>|<\/(p|li|h\d|blockquote)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
  return text.length > EXCERPT_CHARS ? `${text.slice(0, EXCERPT_CHARS)}…` : text;
}

/**
 * Pure: the text hashed to detect a change and, against the previous state,
 * the new topics with the start of their first post.
 */
export function renderForum(
  forum: { url: string; name: string },
  topics: Topic[],
  previous: ForumState | null,
  excerpts: Record<number, string> = {},
): { markdown: string; diff: string } {
  const markdown = recentTopics(topics)
    .map((t) => `${t.id} ${t.created_at} ${t.title}`)
    .join("\n");
  if (!previous) return { markdown, diff: `First reading of the ${forum.name}: nothing to compare yet.` };

  const added = newTopics(topics, previous);
  if (added.length === 0) return { markdown, diff: `The ${forum.name} changed, but no new topic was posted.` };
  return {
    markdown,
    diff: [
      `${forum.name}, new topics since the last check.`,
      "Governance proposals, votes, parameter changes and official announcements matter; questions, chatter and off-topic posts do not.",
      "",
      ...added.flatMap((t) => [
        `## NEW TOPIC: ${t.title} (created ${t.created_at}, ${origin(forum.url)}/t/${t.slug}/${t.id})`,
        excerpts[t.id] ?? "",
        "",
      ]),
    ].join("\n"),
  };
}

const getJson = async (url: string) => {
  const res = await fetch(url, {
    headers: { accept: "application/json", "user-agent": "SolWatch" },
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`${new URL(url).host}: HTTP ${res.status}`);
  return res.json();
};

/** Reads the forum's latest topics; `commit` saves them as the new reference once the change was handled. */
export async function fetchForum(forum: (typeof DISCOURSE_FORUMS)[number]) {
  const { createSupabaseAdmin } = await import("./supabase/admin");
  const readAt = new Date().toISOString();
  const { topic_list } = (await getJson(`${origin(forum.url)}/latest.json`)) as { topic_list: { topics: Topic[] } };
  const topics = topic_list.topics;

  const db = createSupabaseAdmin();
  const { data, error } = await db.from("source_snapshots").select("snapshot").eq("url", forum.url).maybeSingle();
  if (error) throw new Error(`reading snapshot: ${error.message}`);
  const previous = (data?.snapshot as ForumState | undefined) ?? null;

  // First post of each new topic (a few at most per check).
  const excerpts: Record<number, string> = {};
  for (const t of newTopics(topics, previous).slice(0, 5)) {
    try {
      const topic = (await getJson(`${origin(forum.url)}/t/${t.id}.json`)) as {
        post_stream: { posts: { cooked: string }[] };
      };
      excerpts[t.id] = postText(topic.post_stream.posts[0]?.cooked ?? "");
    } catch {
      // The title alone still tells Claude what the topic is about.
    }
  }

  const next: ForumState = { at: readAt, ids: recentTopics(topics).map((t) => t.id) };
  return {
    ...renderForum(forum, topics, previous, excerpts),
    commit: async () => {
      const { error: e } = await db
        .from("source_snapshots")
        .upsert({ url: forum.url, snapshot: next, updated_at: new Date().toISOString() });
      if (e) console.error(`${forum.name} snapshot not saved:`, e.message);
    },
  };
}
