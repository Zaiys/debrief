import { describe, expect, it } from "vitest";

import {
  FLARE_SECONDS,
  LEVEL_DECAY_PER_FRAME,
  advanceEnvelope,
  cadenceLevel,
  drive,
} from "./drive";

const FRAME = 1 / 60;

describe("envelope", () => {
  it("attacks instantly and decays geometrically", () => {
    expect(advanceEnvelope(0, 0.8, FRAME)).toBe(0.8);
    const after = advanceEnvelope(0.8, 0, FRAME);
    expect(after).toBeCloseTo(0.8 * LEVEL_DECAY_PER_FRAME, 6);
  });

  it("fades over the same wall-clock time whatever the frame rate", () => {
    let at60 = 1;
    for (let i = 0; i < 30; i++) at60 = advanceEnvelope(at60, 0, FRAME);
    let at120 = 1;
    for (let i = 0; i < 60; i++) at120 = advanceEnvelope(at120, 0, 1 / 120);
    expect(at120).toBeCloseTo(at60, 3);
    // ~92 % gone half a second after silence.
    expect(at60).toBeLessThan(0.1);
  });

  it("clamps a raw level above one", () => {
    expect(advanceEnvelope(0, 4, FRAME)).toBe(1);
  });
});

describe("cadence fallback", () => {
  it("flares on entry and settles into a pulse", () => {
    expect(cadenceLevel(0, 0)).toBe(1);
    expect(cadenceLevel(0.1, FLARE_SECONDS * 2)).toBeLessThan(1);
    const samples = Array.from({ length: 60 }, (_, i) => cadenceLevel(i / 60, 5));
    expect(Math.max(...samples)).toBeGreaterThan(0.6);
    expect(Math.min(...samples)).toBeLessThan(0.3);
    samples.forEach((v) => {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    });
  });
});

describe("drive", () => {
  const base = { envelope: 0, elapsed: 1, sinceFlare: 1, measured: false, dt: FRAME };

  it("is flat outside the reactive states, whatever the level says", () => {
    for (const state of ["idle", "ambient", "thinking", "error"] as const) {
      const d = drive({ ...base, state, raw: 0.9, envelope: 0.5 });
      expect(d.level).toBe(0);
      expect(d.measured).toBe(false);
      expect(d.envelope).toBeLessThan(0.5); // still decaying toward rest
    }
  });

  it("uses the cadence while speaking until a real level appears, then the envelope", () => {
    const silent = drive({ ...base, state: "speaking", raw: null });
    expect(silent.measured).toBe(false);
    expect(silent.level).toBe(cadenceLevel(1, 1));

    const heard = drive({ ...base, state: "speaking", raw: 0.6 });
    expect(heard.measured).toBe(true);
    expect(heard.level).toBeCloseTo(0.6, 6);

    // Once measured, a momentary zero decays rather than falling back to the cadence.
    const gap = drive({ ...base, state: "speaking", raw: 0, envelope: 0.6, measured: true });
    expect(gap.measured).toBe(true);
    expect(gap.level).toBeCloseTo(0.6 * LEVEL_DECAY_PER_FRAME, 6);
  });

  it("listening follows the microphone and stays still without one", () => {
    expect(drive({ ...base, state: "listening", raw: null }).level).toBe(0);
    expect(drive({ ...base, state: "listening", raw: 0.3 }).level).toBeCloseTo(0.3, 6);
  });
});
