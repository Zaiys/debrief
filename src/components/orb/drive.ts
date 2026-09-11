/**
 * The orb's motion model, kept free of the canvas so it can be tested.
 *
 * Two signals drive the drawing: the state the assistant is in, and a level
 * in 0..1 for how loud the voice (or the microphone) is right now. Raw levels
 * are too jittery to draw from — they strobe — so they pass through an
 * envelope with instant attack and geometric decay, which breathes with
 * speech instead of flickering. When no real level exists (the browser's
 * synthesiser exposes none) a cadence stands in: a pop on the first word and
 * a steady syllable-rate pulse after it.
 */

export type OrbState = "idle" | "ambient" | "listening" | "thinking" | "speaking" | "error";

/** Per-frame decay at 60 fps; ~92 % of the envelope is gone half a second after the sound stops. */
export const LEVEL_DECAY_PER_FRAME = 0.92;
/** How long the entry flare lasts, in seconds. */
export const FLARE_SECONDS = 0.25;
/** Syllable-ish rate for the cadence fallback, in Hz. */
const CADENCE_HZ = 3.1;

/**
 * Advance the envelope by `dt` seconds toward `raw`. Attack is instant; decay
 * is corrected for frame time so the fade takes the same wall-clock time on
 * every refresh rate.
 */
export const advanceEnvelope = (previous: number, raw: number, dt: number): number =>
  Math.max(clamp01(raw), previous * Math.pow(LEVEL_DECAY_PER_FRAME, dt * 60));

/** A stand-in level while speaking without a measurable signal. */
export const cadenceLevel = (elapsed: number, sinceFlare: number): number => {
  const flare = Math.max(0, 1 - sinceFlare / FLARE_SECONDS);
  // Two incommensurate sines so the pulse never settles into a metronome.
  const pulse =
    0.5 +
    0.35 * Math.sin(elapsed * CADENCE_HZ * Math.PI * 2) +
    0.15 * Math.sin(elapsed * 1.7 * Math.PI * 2 + 1.3);
  return clamp01(Math.max(flare, pulse * 0.75));
};

export interface DriveInput {
  state: OrbState;
  /** Measured level 0..1, or null when nothing measurable is available. */
  raw: number | null;
  /** Previous envelope value. */
  envelope: number;
  /** Seconds since the animation started. */
  elapsed: number;
  /** Seconds since the orb last entered the speaking state. */
  sinceFlare: number;
  /** Whether any real level has been seen during this utterance. */
  measured: boolean;
  dt: number;
}

export interface Drive {
  /** The level the drawing should use, 0..1. */
  level: number;
  /** The envelope to carry into the next frame. */
  envelope: number;
  /** Whether a real level has now been seen this utterance. */
  measured: boolean;
}

/**
 * One frame of the drive. While speaking or listening the measured level is
 * used the moment one appears and the cadence stands in until then; other
 * states ignore the level entirely so a stale microphone reading cannot make
 * an idle orb twitch.
 */
export const drive = (input: DriveInput): Drive => {
  const { state, raw, dt, elapsed, sinceFlare } = input;
  const reactive = state === "speaking" || state === "listening";
  if (!reactive) {
    return { level: 0, envelope: advanceEnvelope(input.envelope, 0, dt), measured: false };
  }
  const measured = input.measured || (raw !== null && raw > 0.02);
  const envelope = advanceEnvelope(input.envelope, raw ?? 0, dt);
  if (measured) return { level: clamp01(envelope), envelope, measured };
  const level = state === "speaking" ? cadenceLevel(elapsed, sinceFlare) : 0;
  return { level, envelope, measured };
};

export const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
