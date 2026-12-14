import { describe, expect, it } from "vitest";
import { scheduleCron } from "@/lib/monitor-schedule";

describe("scheduleCron", () => {
  it("turns the text schedules we use into Firecrawl's cron form", () => {
    expect(scheduleCron("every 12 hours")).toBe("0 */12 * * *");
    expect(scheduleCron("Every 6 hours ")).toBe("0 */6 * * *");
    expect(scheduleCron("every 1 hour")).toBe("0 */1 * * *");
    expect(scheduleCron("every 24 hours")).toBe("0 0 * * *");
    expect(scheduleCron("every 30 minutes")).toBe("*/30 * * * *");
  });

  it("keeps a cron expression as is", () => {
    expect(scheduleCron("15 */8 * * *")).toBe("15 */8 * * *");
  });

  it("falls back to every 12 hours when unset or not understood", () => {
    expect(scheduleCron(undefined)).toBe("0 */12 * * *");
    expect(scheduleCron("")).toBe("0 */12 * * *");
    expect(scheduleCron("daily at 9:00")).toBe("0 */12 * * *");
    expect(scheduleCron("every 90 minutes")).toBe("0 */12 * * *");
  });
});
