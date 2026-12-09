import { beforeEach, describe, expect, it, vi } from "vitest";

const speak = vi.fn();
const upload = vi.fn();
const copy = vi.fn();
const updates: { row: Record<string, unknown>; id: string }[] = [];
let twin: { audio_path: string } | null = null;

vi.mock("@/lib/voice", () => ({ speak }));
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
    expect(await ensureAlertVoice({ ...alert, audio_path: "u1/a1.mp3" })).toBe("u1/a1.mp3");
    expect(speak).not.toHaveBeenCalled();
    expect(updates).toEqual([]);
  });

  it("generates the voice once, stores it under the owner's folder and saves the path", async () => {
    speak.mockResolvedValue(new Uint8Array([1, 2, 3]));

    expect(await ensureAlertVoice(alert)).toBe("u1/a1.mp3");
    expect(speak).toHaveBeenCalledWith("Pool paused. Withdrawals are paused.");
    expect(upload).toHaveBeenCalledWith("u1/a1.mp3", expect.any(Uint8Array), expect.objectContaining({ upsert: true }));
    expect(updates).toEqual([{ row: { audio_path: "u1/a1.mp3" }, id: "a1" }]);
  });

  it("copies the voice of another alert with the same text instead of paying again", async () => {
    twin = { audio_path: "u2/other.mp3" };

    expect(await ensureAlertVoice(alert)).toBe("u1/a1.mp3");
    expect(copy).toHaveBeenCalledWith("u2/other.mp3", "u1/a1.mp3");
    expect(speak).not.toHaveBeenCalled();
  });

  it("leaves the alert untouched when ElevenLabs is out of credits", async () => {
    speak.mockRejectedValue(new Error("401 quota_exceeded"));

    await expect(ensureAlertVoice(alert)).rejects.toBeInstanceOf(VoiceUnavailable);
    expect(upload).not.toHaveBeenCalled();
    expect(updates).toEqual([]);
  });
});
