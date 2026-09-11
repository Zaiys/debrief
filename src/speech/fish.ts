import { resolveAccess } from "@/api/provider";

import { browserEngine } from "./browser";
import type { SpeakRequest, TtsEngine } from "./engine";

/**
 * Fish Audio through the hosted `tts` function.
 *
 * Each sentence is one short request for an MP3, decoded and played through
 * Web Audio so the orb can read the real output level. Sentences are fetched
 * as soon as they are queued, so by the time one finishes the next is usually
 * already decoded. Any failure falls back to the browser voice for that
 * utterance — a hosted voice must never leave the app mute.
 */

/** Synthesised audio kept around for replay and prefetch. */
const CACHE_MAX = 24;
const FETCH_TIMEOUT_MS = 12_000;

export interface FishOptions {
  /** 0.5 – 2.0; 1 is the voice's natural pace. */
  speed: number;
}

let options: FishOptions = { speed: 1 };
let ctx: AudioContext | null = null;
let analyser: AnalyserNode | null = null;
let playing = false;
let lastError = "";
let levelBuf: Uint8Array<ArrayBuffer> | null = null;

const cache = new Map<string, Promise<AudioBuffer>>();

export const setFishOptions = (next: Partial<FishOptions>): void => {
  options = { ...options, ...next };
};

const audioContext = (): AudioContext => {
  if (!ctx) {
    ctx = new AudioContext();
    analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.6;
    analyser.connect(ctx.destination);
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
};

const cacheKey = (text: string, voice: string) => `${voice}|${options.speed}|${text}`;

const remember = (key: string, value: Promise<AudioBuffer>) => {
  cache.set(key, value);
  if (cache.size > CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  // A failed synthesis must not be replayed as a failure next time.
  value.catch(() => cache.delete(key));
};

/** Fetch and decode one sentence. Rejects on any failure; the caller falls back. */
const synthesise = async (text: string, voice: string): Promise<AudioBuffer> => {
  const access = await resolveAccess();
  if (!access.ttsUrl) throw new Error("hosted voice needs hosted mode");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(access.ttsUrl, {
      method: "POST",
      headers: access.headers,
      body: JSON.stringify({
        text,
        voice: voice || undefined,
        speed: options.speed,
        format: "mp3",
      }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`voice ${res.status}: ${(await res.text()).slice(0, 120)}`);
    const bytes = await res.arrayBuffer();
    return await audioContext().decodeAudioData(bytes);
  } finally {
    clearTimeout(timer);
  }
};

const audioFor = (text: string, voice: string): Promise<AudioBuffer> => {
  const key = cacheKey(text, voice);
  const hit = cache.get(key);
  if (hit) return hit;
  const p = synthesise(text, voice);
  remember(key, p);
  return p;
};

const playBuffer = (buffer: AudioBuffer, signal: AbortSignal): Promise<void> =>
  new Promise<void>((resolve) => {
    const ac = audioContext();
    const source = ac.createBufferSource();
    source.buffer = buffer;
    source.connect(analyser!);
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      playing = false;
      signal.removeEventListener("abort", onAbort);
      try {
        source.disconnect();
      } catch {
        /* already disconnected */
      }
      resolve();
    };
    const onAbort = () => {
      try {
        source.stop();
      } catch {
        /* not started */
      }
      done();
    };
    if (signal.aborted) {
      done();
      return;
    }
    signal.addEventListener("abort", onAbort);
    source.onended = done;
    playing = true;
    source.start();
  });

export const fishEngine: TtsEngine = {
  id: "fish",

  async speak(req: SpeakRequest) {
    if (req.signal.aborted) return;
    let buffer: AudioBuffer;
    try {
      buffer = await audioFor(req.text, req.voice);
      lastError = "";
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      if (req.signal.aborted) return;
      await browserEngine.speak(req);
      return;
    }
    if (req.signal.aborted) return;
    await playBuffer(buffer, req.signal);
  },

  prefetch(text, voice) {
    void audioFor(text, voice).catch(() => {});
  },

  level() {
    if (!playing || !analyser) return null;
    levelBuf ??= new Uint8Array(new ArrayBuffer(analyser.fftSize));
    analyser.getByteTimeDomainData(levelBuf);
    let sum = 0;
    for (let i = 0; i < levelBuf.length; i++) {
      const v = (levelBuf[i] - 128) / 128;
      sum += v * v;
    }
    const rms = Math.sqrt(sum / levelBuf.length);
    // Speech RMS sits around 0.05–0.3; stretch that into a usable 0..1.
    return Math.min(1, rms * 3.5);
  },

  lastError: () => lastError,
};
