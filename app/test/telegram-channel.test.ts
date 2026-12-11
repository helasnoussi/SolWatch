import { afterEach, describe, expect, it, vi } from "vitest";
import { channelPost, isChannelAlert, postToChannel, type ChannelAlert } from "@/lib/telegram-channel";

function alert(over: Partial<ChannelAlert> = {}): ChannelAlert {
  return {
    url: "https://www.drift.trade/updates",
    language: "en",
    title: "Drift: new <vault> & fees",
    summary: "Drift opened a vault.",
    severity: 2,
    category: "pool_launch",
    publishedOn: "2026-12-11",
    detectedAt: "2026-12-11T10:00:00Z",
    proof: "/proof/sig",
    ...over,
  };
}

describe("public Telegram channel", () => {
  it("posts English alerts about current official sources with a proof", () => {
    expect(isChannelAlert(alert())).toBe(true);
    expect(isChannelAlert(alert({ publishedOn: null }))).toBe(true);
  });

  it("never posts a user's own page, the demo blog or a retired source", () => {
    expect(isChannelAlert(alert({ url: "https://someones-private-page.xyz/blog" }))).toBe(false);
    expect(isChannelAlert(alert({ url: "https://sol-watch-phi.vercel.app/demo" }))).toBe(false);
    expect(isChannelAlert(alert({ url: "https://www.jupresear.ch/latest" }))).toBe(false);
  });

  it("skips other languages, unproven alerts and old posts seen again", () => {
    expect(isChannelAlert(alert({ language: "fr" }))).toBe(false);
    expect(isChannelAlert(alert({ proof: null }))).toBe(false);
    expect(isChannelAlert(alert({ publishedOn: "2026-10-01" }))).toBe(false);
  });

  it("formats the post with escaped text, the source and the proof link", () => {
    expect(channelPost(alert(), "https://sol-watch-phi.vercel.app")).toBe(
      [
        "🟠 <b>Drift: new &lt;vault&gt; &amp; fees</b>",
        "",
        "Drift opened a vault.",
        "",
        'Notable · Pool launch · <a href="https://www.drift.trade/updates">Drift updates</a>',
        '<a href="https://sol-watch-phi.vercel.app/proof/sig">✓ Verify on-chain proof</a>',
      ].join("\n"),
    );
  });
});

describe("postToChannel", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("does nothing until the bot is configured", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "");
    await postToChannel(alert());
    expect(fetch).not.toHaveBeenCalled();
  });

  it("sends to the channel and never throws when Telegram fails", async () => {
    const fetch = vi.fn().mockRejectedValue(new Error("down"));
    vi.stubGlobal("fetch", fetch);
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "123:abc");
    vi.stubEnv("TELEGRAM_CHANNEL", "@SolWatchAlerts");
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(postToChannel(alert())).resolves.toBeUndefined();
    const body = JSON.parse(fetch.mock.calls[0][1].body);
    expect(fetch.mock.calls[0][0]).toBe("https://api.telegram.org/bot123:abc/sendMessage");
    expect(body).toMatchObject({ chat_id: "@SolWatchAlerts", parse_mode: "HTML" });
  });
});
