/**
 * Runs `tasks` one after another, at least `gapMs` apart (counted from
 * `startedAt`, e.g. a list call that shares the same rate limit), and starts
 * none once `budgetMs` has passed since `startedAt`. Firecrawl allows 3
 * monitor requests a minute on our plan, so firing them back to back made most
 * of them fail. Returns how many tasks were started; the rest wait for the
 * next run.
 */
export async function runPaced(
  tasks: (() => Promise<unknown>)[],
  options: {
    gapMs: number;
    budgetMs: number;
    startedAt: number;
    now?: () => number;
    sleep?: (ms: number) => Promise<void>;
  },
): Promise<number> {
  const now = options.now ?? Date.now;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  let last = options.startedAt;
  let started = 0;
  for (const task of tasks) {
    const wait = Math.max(0, last + options.gapMs - now());
    if (now() + wait - options.startedAt > options.budgetMs) break;
    if (wait > 0) await sleep(wait);
    last = now();
    started++;
    await task();
  }
  return started;
}
