import { describe, expect, it } from "vitest";
import { runPaced } from "@/lib/paced";

/** Fake clock: sleeping moves time forward, each task takes 1 s. */
function clock() {
  let t = 0;
  const startedAt: number[] = [];
  return {
    now: () => t,
    sleep: async (ms: number) => {
      t += ms;
    },
    task: () => async () => {
      startedAt.push(t);
      t += 1_000;
    },
    startedAt,
  };
}

describe("runPaced", () => {
  it("spaces calls by the gap, counted from the list call", async () => {
    const c = clock();
    const started = await runPaced([c.task(), c.task(), c.task()], {
      gapMs: 30_000,
      budgetMs: 130_000,
      startedAt: 0,
      now: c.now,
      sleep: c.sleep,
    });
    expect(started).toBe(3);
    expect(c.startedAt).toEqual([30_000, 60_000, 90_000]);
  });

  it("leaves the rest for the next run once the budget is used", async () => {
    const c = clock();
    const tasks = Array.from({ length: 8 }, () => c.task());
    const started = await runPaced(tasks, {
      gapMs: 30_000,
      budgetMs: 130_000,
      startedAt: 0,
      now: c.now,
      sleep: c.sleep,
    });
    expect(started).toBe(4);
    expect(c.startedAt.at(-1)).toBe(120_000);
  });

  it("keeps going after a failed task", async () => {
    const c = clock();
    let ran = 0;
    const started = await runPaced(
      [async () => Promise.reject(new Error("429")).catch(() => ran++), async () => ran++],
      { gapMs: 0, budgetMs: 10_000, startedAt: 0, now: c.now, sleep: c.sleep },
    );
    expect(started).toBe(2);
    expect(ran).toBe(2);
  });
});
