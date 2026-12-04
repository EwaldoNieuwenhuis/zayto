import { createAudioPlayer } from "expo-audio";
import { SuraytAudioManager } from "../../../src/engine/audio";

jest.mock("../../../src/engine/offlineAudioResolver", () => ({
  resolveBundledAudioUri: jest.fn((url: string) =>
    url.startsWith("https://textbook.surayt.com/ok") ? `file:///bundled/${url.slice(-6)}` : null
  ),
}));

describe("SuraytAudioManager playback state and race-condition safety", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("transitions through loading -> playing -> idle when playback finishes", async () => {
    const capture: { cb: ((status: { didJustFinish?: boolean }) => void) | null } = { cb: null };
    const mockPlayer = {
      play: jest.fn(),
      pause: jest.fn(),
      release: jest.fn(),
      setPlaybackRate: jest.fn(),
      addListener: jest.fn((_event: string, cb: (status: { didJustFinish?: boolean }) => void) => {
        capture.cb = cb;
        return { remove: jest.fn() };
      }),
    };
    (createAudioPlayer as jest.Mock).mockReturnValueOnce(mockPlayer);

    const manager = new SuraytAudioManager();
    const statuses: string[] = [];
    const unsubscribe = manager.subscribe(() => {
      statuses.push(
        `${manager.getPlaybackState().status}:${manager.getPlaybackState().activeItemId}`
      );
    });

    const ok = await manager.playPronunciation("w_1", "https://textbook.surayt.com/ok1.mp3");
    expect(ok).toBe(true);
    expect(mockPlayer.play).toHaveBeenCalledTimes(1);
    expect(manager.getPlaybackState()).toEqual({
      activeItemId: "w_1",
      status: "playing",
      errorItemId: null,
    });

    // Simulate playback completion event from expo-audio
    capture.cb?.({ didJustFinish: true });
    expect(manager.getPlaybackState()).toEqual({
      activeItemId: null,
      status: "idle",
      errorItemId: null,
    });
    expect(statuses).toEqual(["loading:w_1", "playing:w_1", "idle:null"]);
    unsubscribe();
  });

  test("togglePronunciation stops active item when tapped a second time", async () => {
    const mockPlayer = {
      play: jest.fn(),
      pause: jest.fn(),
      release: jest.fn(),
      addListener: jest.fn(() => ({ remove: jest.fn() })),
    };
    (createAudioPlayer as jest.Mock).mockReturnValueOnce(mockPlayer);

    const manager = new SuraytAudioManager();
    await manager.togglePronunciation("w_toggle", "https://textbook.surayt.com/ok2.mp3");
    expect(manager.getPlaybackState().status).toBe("playing");

    const toggled = await manager.togglePronunciation(
      "w_toggle",
      "https://textbook.surayt.com/ok2.mp3"
    );
    expect(toggled).toBe(false);
    expect(mockPlayer.pause).toHaveBeenCalledTimes(1);
    expect(manager.getPlaybackState()).toEqual({
      activeItemId: null,
      status: "idle",
      errorItemId: null,
    });
  });

  test("cancels stale overlapping play requests so only the latest request plays", async () => {
    const firstPlayer = {
      play: jest.fn(),
      pause: jest.fn(),
      release: jest.fn(),
      addListener: jest.fn(() => ({ remove: jest.fn() })),
    };
    const secondPlayer = {
      play: jest.fn(),
      pause: jest.fn(),
      release: jest.fn(),
      addListener: jest.fn(() => ({ remove: jest.fn() })),
    };
    (createAudioPlayer as jest.Mock)
      .mockReturnValueOnce(secondPlayer)
      .mockReturnValueOnce(firstPlayer);

    const manager = new SuraytAudioManager();

    // Launch two overlapping requests without awaiting the first
    const p1 = manager.playPronunciation("w_first", "https://textbook.surayt.com/ok1.mp3");
    const p2 = manager.playPronunciation("w_second", "https://textbook.surayt.com/ok2.mp3");

    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1).toBe(false);
    expect(r2).toBe(true);
    expect(manager.getPlaybackState()).toEqual({
      activeItemId: "w_second",
      status: "playing",
      errorItemId: null,
    });
    expect(createAudioPlayer).toHaveBeenCalledTimes(1);
    expect(secondPlayer.play).toHaveBeenCalledTimes(1);
  });

  test("records error state when no audio source is available", async () => {
    const manager = new SuraytAudioManager();
    const ok = await manager.playPronunciation("w_missing", null);
    expect(ok).toBe(false);
    expect(manager.getPlaybackState()).toEqual({
      activeItemId: null,
      status: "error",
      errorItemId: "w_missing",
    });
  });
});
