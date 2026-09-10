import type { VoiceOption } from "@/types";

import { NativeSpeech, isNativePlatform } from "./native";
import {
  bridgeVoiceIds,
  interruptSpeech,
  setBridgeVoiceIds,
  setSupersede,
  setTtsActive,
} from "./state";

const FEMALE_HINTS = [
  "female",
  "samantha",
  "karen",
  "moira",
  "tessa",
  "serena",
  "martha",
  "hazel",
  "susan",
  "libby",
  "sonia",
  "aria",
  "jenny",
  "zira",
  "kate",
  "victoria",
  "fiona",
  "allison",
  "ava",
  "joanna",
  "amy",
  "emma",
  "salli",
  "kimberly",
  "nicky",
  "siri",
  "stephanie",
  "catherine",
];

const HARD_CAP_MS = 60_000;
/** Time to wait before letting the mic reopen, so the tail of playback is never captured. */
const ECHO_GUARD_MS = 350;

/** The preferred voice if available, otherwise the best English female voice the device offers. */
export function pickVoice(preferredURI?: string): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices();
  if (preferredURI) {
    const v = voices.find((v) => v.voiceURI === preferredURI);
    if (v) return v;
  }
  const en = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith("en"));
  const isFem = (v: SpeechSynthesisVoice) =>
    FEMALE_HINTS.some((h) => v.name.toLowerCase().includes(h));
  const natural = en.find((v) => /natural|neural|premium|enhanced/i.test(v.name) && isFem(v));
  if (natural) return natural;
  const fem = en.find(isFem);
  return fem || en[0] || voices[0] || null;
}

/** iOS compact voices sound robotic; enhanced/premium/Siri voices are worth switching to. */
export const isPremiumVoice = (
  v: Pick<VoiceOption, "voiceURI" | "name"> | SpeechSynthesisVoice | null | undefined,
): boolean =>
  !!v && /premium|enhanced|natural|neural|siri/i.test((v.voiceURI || "") + " " + (v.name || ""));

export interface VoiceInventory {
  web: SpeechSynthesisVoice[];
  bridged: VoiceOption[];
}

/**
 * Every voice the device can actually play.
 *
 * On iOS the native layer can expose voices the webview list omits (enhanced
 * or premium bundles, Siri identifiers where allowed). Those are driven through
 * the plugin's AVSpeechSynthesizer instead of web speech.
 */
export const listAllVoices = async (): Promise<VoiceInventory> => {
  const web = window.speechSynthesis.getVoices();
  if (!isNativePlatform()) return { web, bridged: [] };
  try {
    const res = await NativeSpeech.listSynthesisVoices();
    const nativeVoices = res?.voices ?? [];
    const nativeIds = new Set(nativeVoices.map((v) => v.identifier));
    // A webview-listed voice the native layer does not confirm would silently substitute at speak time.
    const playableWeb = web.filter((v) => nativeIds.has(v.voiceURI));
    const webIds = new Set(playableWeb.map((v) => v.voiceURI));
    const extra = nativeVoices.filter((v) => v.identifier && !webIds.has(v.identifier));
    setBridgeVoiceIds(new Set(extra.map((v) => v.identifier)));
    const tag = (v: { identifier: string; name: string; quality: number }) =>
      /siri/i.test(v.identifier + " " + v.name)
        ? " (Siri)"
        : v.quality >= 3
          ? " (Premium)"
          : v.quality === 2
            ? " (Enhanced)"
            : "";
    const bridged: VoiceOption[] = extra.map((v) => ({
      voiceURI: v.identifier,
      name: v.name + tag(v),
      lang: v.language,
      bridged: true,
    }));
    return { web: playableWeb, bridged };
  } catch {
    return { web, bridged: [] };
  }
};

// Retained so iOS garbage collection cannot silence onend mid-utterance.
let currentUtterance: SpeechSynthesisUtterance | null = null;

const makeUtterance = (text: string, preferredURI?: string) => {
  const u = new SpeechSynthesisUtterance(text);
  u.rate = 1.0;
  u.pitch = 1.05;
  const v = pickVoice(preferredURI);
  if (v) u.voice = v;
  currentUtterance = u;
  return u;
};

/** Poll the engine as the source of truth; WKWebView's onend is unreliable in both directions. */
const pollUntilSilent = (startedAt: number, done: () => void) =>
  setInterval(() => {
    const s = window.speechSynthesis;
    const stillGoing = s.speaking || s.pending;
    if ((!stillGoing && Date.now() - startedAt > 600) || Date.now() - startedAt > HARD_CAP_MS)
      done();
  }, 250);

/**
 * Speak, then call `onEnd` once playback has finished (after the echo guard).
 * A new utterance supersedes the previous one, whose `onEnd` never fires.
 */
export function speakThen(text: string, preferredURI?: string, onEnd?: (() => void) | null): void {
  interruptSpeech(); // a new utterance invalidates the previous one's onEnd
  let done = false;
  let cancelled = false;
  let timer: ReturnType<typeof setInterval> | ReturnType<typeof setTimeout> | null = null;

  const finish = () => {
    if (done) return;
    done = true;
    if (timer) {
      clearInterval(timer);
      clearTimeout(timer);
    }
    setTtsActive(false);
    currentUtterance = null;
    if (onEnd && !cancelled) setTimeout(onEnd, ECHO_GUARD_MS);
  };

  if (isNativePlatform() && preferredURI && bridgeVoiceIds.has(preferredURI)) {
    setSupersede(() => {
      cancelled = true;
      NativeSpeech.stopNative().catch(() => {});
      finish();
    });
    try {
      window.speechSynthesis.cancel();
    } catch {
      /* no web synthesis */
    }
    setTtsActive(true);
    NativeSpeech.speakNative({ text, voiceId: preferredURI }).then(finish, finish);
    timer = setTimeout(finish, HARD_CAP_MS);
    return;
  }

  setSupersede(() => {
    cancelled = true;
    finish();
  });
  try {
    window.speechSynthesis.cancel();
    const u = makeUtterance(text, preferredURI);
    u.onend = finish;
    u.onerror = finish;
    setTtsActive(true);
    window.speechSynthesis.speak(u);
    timer = pollUntilSilent(Date.now(), finish);
  } catch {
    finish();
  }
}

export function speak(text: string, preferredURI?: string): void {
  speakThen(text, preferredURI, null);
}

/** Speak one segment and resolve when the engine is actually done. Callers own the ttsActive bookkeeping. */
const rawSpeak = (text: string, preferredURI?: string) =>
  new Promise<void>((resolve) => {
    try {
      if (isNativePlatform() && preferredURI && bridgeVoiceIds.has(preferredURI)) {
        NativeSpeech.speakNative({ text, voiceId: preferredURI }).then(
          () => resolve(),
          () => resolve(),
        );
        return;
      }
      const u = makeUtterance(text, preferredURI);
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        clearInterval(poll);
        resolve();
      };
      u.onend = done;
      u.onerror = done;
      window.speechSynthesis.speak(u);
      const poll = pollUntilSilent(Date.now(), done);
    } catch {
      resolve();
    }
  });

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
export function createSpeechStream(preferredURI?: string, onAllDone?: () => void): SpeechStream {
  interruptSpeech();
  let queue: string[] = [];
  let playing = false;
  let ended = false;
  let done = false;
  let cancelled = false;

  const finish = () => {
    if (done) return;
    done = true;
    setTtsActive(false);
    currentUtterance = null;
    if (onAllDone && !cancelled) setTimeout(onAllDone, ECHO_GUARD_MS);
  };

  setSupersede(() => {
    cancelled = true;
    queue = [];
    try {
      window.speechSynthesis.cancel();
    } catch {
      /* no web synthesis */
    }
    if (isNativePlatform()) NativeSpeech.stopNative().catch(() => {});
    finish();
  });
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
    rawSpeak(seg, preferredURI).then(() => {
      if (!done) playNext();
    });
  };

  return {
    push(sentence) {
      if (done || !sentence || !sentence.trim()) return;
      queue.push(sentence.trim());
      if (!playing) playNext();
    },
    end() {
      ended = true;
      if (!playing && !queue.length) finish();
    },
    cancel() {
      if (!done) {
        cancelled = true;
        queue = [];
        try {
          window.speechSynthesis.cancel();
        } catch {
          /* no web synthesis */
        }
        if (isNativePlatform()) NativeSpeech.stopNative().catch(() => {});
        finish();
      }
    },
    get active() {
      return !done;
    },
  };
}

/** Keep the retained utterance reachable for the module's lifetime. */
export const currentlySpeaking = () => currentUtterance;
