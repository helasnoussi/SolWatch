import { beforeEach, describe, expect, it, vi } from "vitest";

const speak = vi.fn();
const upload = vi.fn();
const copy = vi.fn();
const updates: { row: Record<string, unknown>; id: string }[] = [];
let twin: { audio_path: string } | null = null;

const takeDailyBudget = vi.fn();

vi.mock("@/lib/voice", () => ({ speak }));
vi.mock("@/lib/quota", () => ({ GUEST_BUDGETS: { newVoices: { key: "guest-new-voices", limit: 30 } }, takeDailyBudget }));
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdmin: () => {
    // Chainable stand-in for .select().eq().eq().not().limit().maybeSingle()
    const query = {
      eq: () => query,
      not: () => query,
      limit: () => query,
      maybeSingle: async () => ({ data: twin }),
    };
    return {
      from: () => ({
        select: () => query,
        update: (row: Record<string, unknown>) => ({
          eq: async (_col: string, id: string) => {
            updates.push({ row, id });
            return { error: null };
          },
        }),
      }),
      storage: { from: () => ({ upload, copy }) },
    };
  },
}));

const { ensureAlertVoice, VoiceUnavailable } = await import("@/lib/alert-voice");

const alert = { id: "a1", user_id: "u1", title: "Pool paused", summary: "Withdrawals are paused.", audio_path: null };

describe("voice generated on first listen", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    updates.length = 0;
    twin = null;
    vi.spyOn(console, "error").mockImplementation(() => {});
    upload.mockResolvedValue({ error: null });
    copy.mockResolvedValue({ error: null });
  });

  it("returns the existing file without calling ElevenLabs", async () => {
    expect(await ensureAlertVoice({ ...alert, audio_path: "u1/a1.mp3" }, true)).toBe("u1/a1.mp3");
    expect(speak).not.toHaveBeenCalled();
    expect(updates).toEqual([]);
    expect(takeDailyBudget).not.toHaveBeenCalled();
  });

  it("generates the voice once, stores it under the owner's folder and saves the path", async () => {
    speak.mockResolvedValue(new Uint8Array([1, 2, 3]));

    expect(await ensureAlertVoice(alert, false)).toBe("u1/a1.mp3");
    expect(speak).toHaveBeenCalledWith("Pool paused. Withdrawals are paused.");
    expect(upload).toHaveBeenCalledWith("u1/a1.mp3", expect.any(Uint8Array), expect.objectContaining({ upsert: true }));
    expect(updates).toEqual([{ row: { audio_path: "u1/a1.mp3" }, id: "a1" }]);
  });

  it("copies the voice of another alert with the same text instead of paying again", async () => {
    twin = { audio_path: "u2/other.mp3" };

    expect(await ensureAlertVoice(alert, false)).toBe("u1/a1.mp3");
    expect(copy).toHaveBeenCalledWith("u2/other.mp3", "u1/a1.mp3");
    expect(speak).not.toHaveBeenCalled();
  });

  it("leaves the alert untouched when ElevenLabs is out of credits", async () => {
    speak.mockRejectedValue(new Error("401 quota_exceeded"));

    await expect(ensureAlertVoice(alert, false)).rejects.toBeInstanceOf(VoiceUnavailable);
    expect(upload).not.toHaveBeenCalled();
    expect(updates).toEqual([]);
  });

  it("takes a new guest voice from the shared daily budget", async () => {
    speak.mockResolvedValue(new Uint8Array([1, 2, 3]));
    takeDailyBudget.mockResolvedValue(true);

    expect(await ensureAlertVoice(alert, true)).toBe("u1/a1.mp3");
    expect(takeDailyBudget).toHaveBeenCalledWith({ key: "guest-new-voices", limit: 30 });
    expect(speak).toHaveBeenCalled();
  });

  it("refuses a new guest voice once the budget is used up, without calling ElevenLabs", async () => {
    takeDailyBudget.mockResolvedValue(false);

    await expect(ensureAlertVoice(alert, true)).rejects.toBeInstanceOf(VoiceUnavailable);
    expect(speak).not.toHaveBeenCalled();
    expect(updates).toEqual([]);
  });

  it("still copies an existing voice for a guest for free", async () => {
    twin = { audio_path: "u2/other.mp3" };

    expect(await ensureAlertVoice(alert, true)).toBe("u1/a1.mp3");
    expect(takeDailyBudget).not.toHaveBeenCalled();
  });

  it("does not count signed-in users against the guest budget", async () => {
    speak.mockResolvedValue(new Uint8Array([1, 2, 3]));

    await ensureAlertVoice(alert, false);
    expect(takeDailyBudget).not.toHaveBeenCalled();
  });
});
