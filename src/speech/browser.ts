import type { SpeakRequest, TtsEngine } from "./engine";

/**
 * The browser's own synthesiser (`speechSynthesis`). Free, offline, and
 * uneven: voice quality depends entirely on what the OS ships, and end events
 * are unreliable enough that playback is polled rather than trusted.
 */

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
  "stephanie",
  "catherine",
];

/** No single utterance may hold the speaking flag longer than this. */
const HARD_CAP_MS = 60_000;
/** A word boundary counts as "loud" for this long. */
const BOUNDARY_PULSE_MS = 140;

const synth = () => (typeof window === "undefined" ? undefined : window.speechSynthesis);

/** Every voice the browser offers. Empty until the engine has loaded them (see `voiceschanged`). */
export const listBrowserVoices = (): SpeechSynthesisVoice[] => synth()?.getVoices() ?? [];

/** The preferred voice if available, otherwise the best English female voice the device offers. */
export function pickVoice(preferredURI?: string): SpeechSynthesisVoice | null {
  const voices = listBrowserVoices();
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

// Retained so garbage collection cannot silence onend mid-utterance (a WebKit quirk).
let currentUtterance: SpeechSynthesisUtterance | null = null;
let speakingSince = 0;
let lastBoundaryAt = 0;
let sawBoundary = false;
let lastError = "";

/** Poll the engine as the source of truth; onend is unreliable in both directions. */
const pollUntilSilent = (startedAt: number, done: () => void) =>
  setInterval(() => {
    const s = synth();
    const stillGoing = !!s && (s.speaking || s.pending);
    if ((!stillGoing && Date.now() - startedAt > 600) || Date.now() - startedAt > HARD_CAP_MS)
      done();
  }, 250);

export const browserEngine: TtsEngine = {
  id: "browser",

  speak({ text, voice, signal }: SpeakRequest) {
    return new Promise<void>((resolve) => {
      const s = synth();
      if (!s) {
        lastError = "speech synthesis unavailable";
        resolve();
        return;
      }
      let settled = false;
      let poll: ReturnType<typeof setInterval> | null = null;
      const done = () => {
        if (settled) return;
        settled = true;
        if (poll) clearInterval(poll);
        signal.removeEventListener("abort", onAbort);
        currentUtterance = null;
        speakingSince = 0;
        resolve();
      };
      const onAbort = () => {
        try {
          s.cancel();
        } catch {
          /* nothing to cancel */
        }
        done();
      };
      if (signal.aborted) {
        done();
        return;
      }
      signal.addEventListener("abort", onAbort);

      try {
        s.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.rate = 1.0;
        u.pitch = 1.05;
        const v = pickVoice(voice);
        if (v) u.voice = v;
        u.onend = done;
        u.onerror = (e) => {
          if (e.error !== "interrupted" && e.error !== "canceled") lastError = String(e.error);
          done();
        };
        u.onboundary = () => {
          sawBoundary = true;
          lastBoundaryAt = Date.now();
        };
        currentUtterance = u;
        speakingSince = Date.now();
        sawBoundary = false;
        lastError = "";
        s.speak(u);
        poll = pollUntilSilent(speakingSince, done);
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
        done();
      }
    });
  },

  level() {
    if (!currentUtterance || !speakingSince) return null;
    // Boundary events are the only loudness proxy the API offers; engines that
    // never send them leave the orb to its own cadence.
    if (!sawBoundary) return null;
    return Date.now() - lastBoundaryAt < BOUNDARY_PULSE_MS ? 1 : 0.25;
  },

  lastError: () => lastError,
};
