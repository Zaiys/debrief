import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { configureSpeech, createSpeechStream, speak, speakThen, type TtsEngine } from "./engine";
import { interruptSpeech, isTtsActive, setTtsListener } from "./state";

/** An engine that records what it was asked to say and finishes when told to. */
function fakeEngine() {
  const spoken: string[] = [];
  const voices: string[] = [];
  const prefetched: string[] = [];
  const pending: Array<() => void> = [];
  const engine: TtsEngine = {
    id: "browser",
    speak({ text, voice, signal }) {
      spoken.push(text);
      voices.push(voice);
      return new Promise<void>((resolve) => {
        const finish = () => resolve();
        signal.addEventListener("abort", finish);
        pending.push(finish);
      });
    },
    prefetch(text) {
      prefetched.push(text);
    },
  };
  return {
    engine,
    spoken,
    voices,
    prefetched,
    /** Finish the oldest utterance still playing. */
    finishNext() {
      const f = pending.shift();
      f?.();
    },
  };
}

describe("speech engine orchestration", () => {
  let fake: ReturnType<typeof fakeEngine>;
  let active: boolean[];

  beforeEach(() => {
    vi.useFakeTimers();
    fake = fakeEngine();
    active = [];
    setTtsListener((v) => active.push(v));
    configureSpeech({ engine: fake.engine, voice: "default-voice" });
  });

  afterEach(() => {
    interruptSpeech();
    setTtsListener(null);
    vi.useRealTimers();
  });

  it("speakThen passes the configured voice, marks speaking, and calls onEnd after the echo guard", async () => {
    const onEnd = vi.fn();
    speakThen("Hello there.", onEnd);
    expect(fake.spoken).toEqual(["Hello there."]);
    expect(fake.voices).toEqual(["default-voice"]);
    expect(isTtsActive()).toBe(true);

    fake.finishNext();
    await vi.advanceTimersByTimeAsync(0);
    expect(isTtsActive()).toBe(false);
    expect(onEnd).not.toHaveBeenCalled(); // echo guard still running
    await vi.advanceTimersByTimeAsync(400);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it("a voice override applies to that utterance only", () => {
    speak("Preview.", { voice: "other" });
    speak("Normal.");
    expect(fake.voices).toEqual(["other", "default-voice"]);
  });

  it("a new utterance supersedes the previous one, whose onEnd never fires", async () => {
    const first = vi.fn();
    const second = vi.fn();
    speakThen("First.", first);
    speakThen("Second.", second);
    expect(fake.spoken).toEqual(["First.", "Second."]);
    // The first engine call was aborted and has resolved; only the second is live.
    await vi.advanceTimersByTimeAsync(0);
    fake.finishNext(); // drains the (already settled) first
    fake.finishNext(); // finishes the second
    await vi.advanceTimersByTimeAsync(400);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("a stream plays sentences back to back, prefetches, and fires onAllDone once after the last", async () => {
    const done = vi.fn();
    const stream = createSpeechStream(done);
    stream.push("One.");
    stream.push("Two.");
    expect(fake.prefetched).toEqual(["One.", "Two."]);
    expect(fake.spoken).toEqual(["One."]); // second waits its turn
    expect(isTtsActive()).toBe(true);

    fake.finishNext();
    await vi.advanceTimersByTimeAsync(0);
    expect(fake.spoken).toEqual(["One.", "Two."]);

    stream.end();
    expect(stream.active).toBe(true); // still playing "Two."
    fake.finishNext();
    await vi.advanceTimersByTimeAsync(0);
    expect(stream.active).toBe(false);
    expect(isTtsActive()).toBe(false);
    await vi.advanceTimersByTimeAsync(400);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it("ending an empty stream finishes immediately; cancelling never fires onAllDone", async () => {
    const done = vi.fn();
    const empty = createSpeechStream(done);
    empty.end();
    expect(empty.active).toBe(false);
    await vi.advanceTimersByTimeAsync(400);
    expect(done).toHaveBeenCalledTimes(1);

    const cancelled = vi.fn();
    const s = createSpeechStream(cancelled);
    s.push("Never heard in full.");
    s.cancel();
    expect(s.active).toBe(false);
    await vi.advanceTimersByTimeAsync(400);
    expect(cancelled).not.toHaveBeenCalled();
  });

  it("blank pushes are ignored and the speaking flag is reported to the listener", () => {
    const s = createSpeechStream();
    s.push("   ");
    expect(fake.spoken).toEqual([]);
    s.end();
    expect(active).toEqual([true, false]);
  });
});
