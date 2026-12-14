/**
 * Pure: the cron expression of a monitor schedule. Firecrawl turns a text
 * schedule ("every 12 hours") into a cron expression and only returns the
 * cron when monitors are listed, so SolWatch sends and compares cron
 * expressions. Accepts a 5-field cron, or "every N minutes" / "every N hours".
 */
export function scheduleCron(value: string | undefined, fallback = "0 */12 * * *"): string {
  const text = value?.trim().toLowerCase();
  if (!text) return fallback;
  if (/^\S+( \S+){4}$/.test(text)) return text;
  const every = /^every (\d+) (minute|hour)s?$/.exec(text);
  if (!every) return fallback;
  const n = Number(every[1]);
  if (every[2] === "minute" && n >= 1 && n < 60) return `*/${n} * * * *`;
  if (every[2] === "hour" && n >= 1 && n <= 24) return n === 24 ? "0 0 * * *" : `0 */${n} * * *`;
  return fallback;
}
