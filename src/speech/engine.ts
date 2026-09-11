import { interruptSpeech, setSupersede, setTtsActive } from "./state";

/**
 * Text-to-speech is pluggable: the browser's own synthesiser or a hosted voice.
 * This module owns everything an engine should not have to think about —
 * which engine and voice are current, the "app is speaking" flag, the echo
 * guard before the mic reopens, supersession, and back-to-back sentence
 * streaming. Engines implement `speak` for one utterance and nothing else.
 */

export type TtsEngineId = "browser" | "fish";

export interface SpeakRequest {
  text: string;
  /** Engine-specific voice identifier; empty means the engine's default. */
  voice: string;
  /** Aborted when the utterance is superseded, cancelled, or interrupted. */
  signal: AbortSignal;
}

export interface TtsEngine {
  readonly id: TtsEngineId;
  /**
   * Play one utterance to completion. Resolves — never rejects — when playback
   * ends, fails, or `signal` aborts. Failures are the engine's to report
   * through `lastError`.
   */
  speak(req: SpeakRequest): Promise<void>;
  /** Begin synthesising ahead of `speak`, so consecutive sentences play without a gap. */
  prefetch?(text: string, voice: string): void;
  /**
   * Live output loudness in 0..1 for the orb, or `null` when the engine has no
   * signal to offer (the orb then animates on cadence instead).
   */
  level?(): number | null;
  /** The most recent failure, for the diagnostics line. */
  lastError?(): string;
}

/** Time to wait before letting the mic reopen, so the tail of playback is never captured. */
const ECHO_GUARD_MS = 350;

let engine: TtsEngine | null = null;
let defaultVoice = "";

export interface SpeechConfig {
  engine: TtsEngine;
  voice: string;
}

/** Install the engine and voice every subsequent utterance uses. */
export function configureSpeech(cfg: SpeechConfig): void {
  engine = cfg.engine;
  defaultVoice = cfg.voice;
}

export const activeEngine = (): TtsEngine | null => engine;

/** Live output level of whatever is speaking, or `null` when nothing is or the engine cannot say. */
export const outputLevel = (): number | null => engine?.level?.() ?? null;

export interface SpeakOptions {
  /** Override the configured voice for this utterance only (voice previews). */
  voice?: string;
}

/** One utterance through the engine; the promise settles when playback is over. */
const play = (text: string, voice: string, signal: AbortSignal): Promise<void> => {
  if (!engine || signal.aborted) return Promise.resolve();
  return engine.speak({ text, voice, signal }).catch(() => {});
};

/**
 * Speak, then call `onEnd` once playback has finished (after the echo guard).
 * A new utterance supersedes the previous one, whose `onEnd` never fires.
 */
export function speakThen(text: string, onEnd?: (() => void) | null, opts?: SpeakOptions): void {
  interruptSpeech(); // a new utterance invalidates the previous one's onEnd
  const controller = new AbortController();
  let done = false;
  let cancelled = false;

  const finish = () => {
    if (done) return;
    done = true;
    setSupersede(null);
    setTtsActive(false);
    if (onEnd && !cancelled) setTimeout(onEnd, ECHO_GUARD_MS);
  };

  setSupersede(() => {
    cancelled = true;
    controller.abort();
    finish();
  });
  setTtsActive(true);
  void play(text, opts?.voice ?? defaultVoice, controller.signal).then(finish);
}

export function speak(text: string, opts?: SpeakOptions): void {
  speakThen(text, null, opts);
}

export interface SpeechStream {
  push: (sentence: string) => void;
  end: () => void;
  cancel: () => void;
  readonly active: boolean;
}

/**
 * Streamed speech: push sentences as they arrive and they play back-to-back
 * under one speaking window. The echo guard and `onAllDone` fire only after
 * the final segment; a superseded or cancelled stream never fires `onAllDone`.
 */
export function createSpeechStream(onAllDone?: () => void, opts?: SpeakOptions): SpeechStream {
  interruptSpeech();
  const voice = opts?.voice ?? defaultVoice;
  const controller = new AbortController();
  let queue: string[] = [];
  let playing = false;
  let ended = false;
  let done = false;
  let cancelled = false;

  const finish = () => {
    if (done) return;
    done = true;
    setSupersede(null);
    setTtsActive(false);
    if (onAllDone && !cancelled) setTimeout(onAllDone, ECHO_GUARD_MS);
  };

  const cancel = () => {
    if (done) return;
    cancelled = true;
    queue = [];
    controller.abort();
    finish();
  };

  setSupersede(cancel);
  setTtsActive(true);

  const playNext = () => {
    if (done) return;
    const seg = queue.shift();
    if (seg === undefined) {
      if (ended) finish();
      else playing = false;
      return;
    }
    playing = true;
    void play(seg, voice, controller.signal).then(() => {
      if (!done) playNext();
    });
  };

  return {
    push(sentence) {
      if (done || !sentence || !sentence.trim()) return;
      const seg = sentence.trim();
      queue.push(seg);
      engine?.prefetch?.(seg, voice);
      if (!playing) playNext();
    },
    end() {
      ended = true;
      if (!playing && !queue.length) finish();
    },
    cancel,
    get active() {
      return !done;
    },
  };
}
