/** An item published this many days before SolWatch saw it is flagged as an older post. */
export const OLDER_POST_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The agent's `published_on`, kept only if it is a real calendar date that is
 * not in the future (a bad date is dropped rather than shown).
 */
export function publicationDate(value: string | null | undefined, now = new Date()): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return null;
  return date.getTime() > now.getTime() + DAY_MS ? null : value;
}

/** True when the alert is about an item published well before it was detected. */
export function isOlderPost(publishedOn: string | null | undefined, detectedAt: string): boolean {
  if (!publishedOn) return false;
  const gap = new Date(detectedAt).getTime() - new Date(`${publishedOn}T00:00:00Z`).getTime();
  return gap > OLDER_POST_DAYS * DAY_MS;
}

/** "Oct 1, 2026", in UTC so server and browser agree. */
export const formatPublished = (publishedOn: string) =>
  new Date(`${publishedOn}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
