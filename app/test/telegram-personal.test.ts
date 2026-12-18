import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Row = Record<string, unknown>;
let links: Row[] = [];

/** In-memory stand-in for the few supabase-js chains the module uses. */
function query(op: "select" | "delete" | "update", patch?: Row) {
  const filters: ((r: Row) => boolean)[] = [];
  const run = () => {
    const hit = links.filter((r) => filters.every((f) => f(r)));
    if (op === "delete") links = links.filter((r) => !hit.includes(r));
    if (op === "update") hit.forEach((r) => Object.assign(r, patch));
    return { data: hit, error: null };
  };
  const q = {
    eq: (c: string, v: unknown) => (filters.push((r) => r[c] === v), q),
    neq: (c: string, v: unknown) => (filters.push((r) => r[c] !== v), q),
    gt: (c: string, v: string) => (filters.push((r) => typeof r[c] === "string" && (r[c] as string) > v), q),
    in: (c: string, vs: unknown[]) => (filters.push((r) => vs.includes(r[c])), q),
    not: (c: string) => (filters.push((r) => r[c] !== null && r[c] !== undefined), q),
    maybeSingle: async () => ({ data: run().data[0] ?? null, error: null }),
    then: (resolve: (v: unknown) => void) => resolve(run()),
  };
  return q;
}

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdmin: () => ({
    from: () => ({
      select: () => query("select"),
      delete: () => query("delete"),
      update: (patch: Row) => query("update", patch),
    }),
  }),
}));

const {
  botLink,
  handleUpdate,
  hashLinkToken,
  newLinkToken,
  notifyWatchers,
  parseCommand,
  personalMessage,
  telegramLanguage,
} = await import("@/lib/telegram-personal");
const { dashboardText } = await import("@/lib/i18n/dashboard");

const SITE = "https://sol-watch-phi.vercel.app";
const fetchMock = vi.fn();
const sent = () =>
  fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body) as { chat_id: number; text: string });
const inMinutes = (m: number) => new Date(Date.now() + m * 60_000).toISOString();
const privateMessage = (text: string, id = 42) => ({ message: { chat: { id, type: "private" }, text } });

beforeEach(() => {
  links = [];
  fetchMock.mockReset().mockResolvedValue(new Response("{}", { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("TELEGRAM_BOT_TOKEN", "123:abc");
  vi.stubEnv("APP_URL", SITE);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("bot commands", () => {
  it("reads /start with or without a token, and /stop", () => {
    expect(parseCommand("/start abc_-1")).toEqual({ command: "start", token: "abc_-1" });
    expect(parseCommand("/start")).toEqual({ command: "start", token: null });
    expect(parseCommand("/start@SolWatchAppBot tok")).toEqual({ command: "start", token: "tok" });
    expect(parseCommand(" /stop ")).toEqual({ command: "stop" });
    expect(parseCommand("hello")).toEqual({ command: "other" });
    expect(parseCommand(undefined)).toEqual({ command: "other" });
  });

  it("makes link tokens that fit Telegram's start parameter", () => {
    const token = newLinkToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(botLink(token)).toBe(`https://t.me/SolWatchAppBot?start=${token}`);
    expect(hashLinkToken(token)).not.toContain(token);
  });
});

describe("linking", () => {
  it("links the account whose valid token is in /start, once", async () => {
    links = [{ user_id: "u1", chat_id: null, link_token_hash: hashLinkToken("tok"), link_expires_at: inMinutes(10) }];
    await handleUpdate(privateMessage("/start tok"));
    expect(links[0]).toMatchObject({ chat_id: 42, link_token_hash: null, link_expires_at: null });
    expect(sent()[0].text).toContain("Connected");

    // The token is spent.
    await handleUpdate(privateMessage("/start tok", 7));
    expect(links[0].chat_id).toBe(42);
    expect(sent()[1].text).toContain("expired");
  });

  it("refuses an expired token", async () => {
    links = [{ user_id: "u1", chat_id: null, link_token_hash: hashLinkToken("tok"), link_expires_at: inMinutes(-1) }];
    await handleUpdate(privateMessage("/start tok"));
    expect(links[0].chat_id).toBeNull();
    expect(sent()[0].text).toContain("expired");
  });

  it("moves a chat to the latest account linked", async () => {
    links = [
      { user_id: "old", chat_id: 42 },
      { user_id: "new", chat_id: null, link_token_hash: hashLinkToken("tok"), link_expires_at: inMinutes(10) },
    ];
    await handleUpdate(privateMessage("/start tok"));
    expect(links).toEqual([expect.objectContaining({ user_id: "new", chat_id: 42 })]);
  });

  it("unlinks on /stop and when the user blocks the bot", async () => {
    links = [{ user_id: "u1", chat_id: 42 }];
    await handleUpdate(privateMessage("/stop"));
    expect(links).toEqual([]);

    links = [{ user_id: "u1", chat_id: 42 }];
    await handleUpdate({ my_chat_member: { chat: { id: 42, type: "private" }, new_chat_member: { status: "kicked" } } });
    expect(links).toEqual([]);
  });

  it("answers in the language of the user's Telegram app before an account is linked", async () => {
    await handleUpdate({ message: { chat: { id: 42, type: "private" }, text: "hello", from: { language_code: "de-AT" } } });
    const de = dashboardText("de");
    expect(sent()[0].text.startsWith(de.tgHello.split("{hint}")[0])).toBe(true);
    expect(sent()[0].text).toContain(de.telegramConnect);
    expect(telegramLanguage("pt-br")).toBe("pt");
    expect(telegramLanguage("xx")).toBeNull();
    expect(telegramLanguage(undefined)).toBeNull();
  });

  it("ignores groups and channels", async () => {
    await handleUpdate({ message: { chat: { id: -100, type: "supergroup" }, text: "/start tok" } });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("personal alerts", () => {
  const alert = {
    url: "https://www.drift.trade/updates",
    title: "Drift: new <vault>",
    summary: "Drift opened a vault & more.",
    severity: 3,
    category: "security",
    proof: "/proof/sig",
  };

  it("formats the message with the user's label, the proof and the dashboard", () => {
    expect(personalMessage({ ...alert, label: "My Drift" }, SITE)).toBe(
      [
        "🔴 <b>Drift: new &lt;vault&gt;</b>",
        "",
        "Drift opened a vault &amp; more.",
        "",
        'Critical · Security · <a href="https://www.drift.trade/updates">My Drift</a>',
        `<a href="${SITE}/proof/sig">✓ Verify on-chain proof</a> · <a href="${SITE}/dashboard">Dashboard</a>`,
      ].join("\n"),
    );
    expect(personalMessage({ ...alert, label: "x", proof: null }, SITE)).not.toContain("proof");
  });

  it("writes the labels and links in the alert's language", () => {
    const fr = dashboardText("fr");
    const message = personalMessage({ ...alert, label: "My Drift" }, SITE, fr);
    expect(message).toContain(`${fr.severity3} · ${fr.categorySecurity} · `);
    expect(message).toContain(`>${fr.verifyProof}</a>`);
    expect(message).not.toContain("Critical");
  });

  it("sends only to watchers who linked Telegram, each with their label", async () => {
    links = [
      { user_id: "a", chat_id: 1 },
      { user_id: "b", chat_id: null, link_token_hash: "h" },
      { user_id: "other", chat_id: 3 },
    ];
    await notifyWatchers(
      [
        { user_id: "a", label: "Drift (mine)" },
        { user_id: "b", label: "Drift" },
      ],
      alert,
    );
    expect(sent()).toEqual([expect.objectContaining({ chat_id: 1, text: expect.stringContaining("Drift (mine)") })]);
  });

  it("unlinks a user who blocked the bot and never throws", async () => {
    links = [{ user_id: "a", chat_id: 1 }];
    fetchMock.mockResolvedValue(new Response("{}", { status: 403 }));
    await notifyWatchers([{ user_id: "a", label: "x" }], alert);
    expect(links).toEqual([]);

    links = [{ user_id: "a", chat_id: 1 }];
    fetchMock.mockRejectedValue(new Error("down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(notifyWatchers([{ user_id: "a", label: "x" }], alert)).resolves.toBeUndefined();
  });

  it("does nothing until the bot is configured", async () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "");
    links = [{ user_id: "a", chat_id: 1 }];
    await notifyWatchers([{ user_id: "a", label: "x" }], alert);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
