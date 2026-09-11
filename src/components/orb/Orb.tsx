import { useEffect, useRef, type ReactNode } from "react";

import { micLevel, startMicMeter, stopMicMeter } from "@/audio/micLevel";
import { outputLevel } from "@/speech";
import { BRAND, paletteFor } from "@/theme";

import { drive, type OrbState } from "./drive";

interface Props {
  state: OrbState;
  dark: boolean;
  size?: number;
  onClick: () => void;
  /** The status label drawn over the orb. */
  children?: ReactNode;
}

const PARTICLES = 132;
const TAU = Math.PI * 2;
/** How far the drawing may extend past the button on each side. */
const overhang = (size: number) => Math.round(size * 0.28);

interface Particle {
  angle: number;
  /** Radians per second at rest. */
  spin: number;
  /** Radial jitter in px, at the reference size. */
  offset: number;
  radius: number;
  phase: number;
}

const makeParticles = (): Particle[] => {
  // Deterministic layout: the same orb every visit.
  let seed = 7;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  return Array.from({ length: PARTICLES }, (_, i) => ({
    angle: (i / PARTICLES) * TAU + (rand() - 0.5) * 0.06,
    spin: (0.05 + rand() * 0.07) * (rand() < 0.5 ? -1 : 1),
    offset: (rand() - 0.5) * 7,
    radius: 0.8 + rand() * 1.1,
    phase: rand() * TAU,
  }));
};

const hexAlpha = (hex: string, alpha: number): string => {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r},${g},${b},${alpha.toFixed(3)})`;
};

/** Per-state motion: how fast the ring turns and how far particles sit from the core. */
const MOTION: Record<OrbState, { spin: number; alpha: number }> = {
  idle: { spin: 1, alpha: 0.55 },
  ambient: { spin: 0.35, alpha: 0.3 },
  listening: { spin: 1.4, alpha: 0.8 },
  thinking: { spin: 5, alpha: 0.7 },
  speaking: { spin: 1.8, alpha: 0.95 },
  error: { spin: 0, alpha: 0.35 },
};

/**
 * The assistant's presence: a paper core inside a ring of ink particles that
 * breathes at rest, draws inward while listening, churns while thinking and
 * flares outward with the voice while speaking. Motion follows the measured
 * output or microphone level when one exists (see `drive.ts`).
 */
export function Orb({ state, dark, size = 190, onClick, children }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<OrbState>(state);
  const darkRef = useRef(dark);
  const flareAtRef = useRef(0);

  useEffect(() => {
    if (state === "speaking" && stateRef.current !== "speaking")
      flareAtRef.current = performance.now();
    stateRef.current = state;
  }, [state]);
  useEffect(() => {
    darkRef.current = dark;
  }, [dark]);

  // The microphone meter runs only while the orb is listening.
  useEffect(() => {
    if (state === "listening") {
      void startMicMeter();
      return () => stopMicMeter();
    }
    return undefined;
  }, [state]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const particles = makeParticles();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    // The canvas overhangs the button so the glow and the flared ring are never clipped.
    const extent = size + 2 * overhang(size);
    canvas.width = extent * dpr;
    canvas.height = extent * dpr;
    ctx.scale(dpr, dpr);

    // Geometry is authored at 190 px and scaled, so offsets read the same at any size.
    const scale = size / 190;
    const centre = extent / 2;
    const core = 190 * 0.36 * scale;
    const ringRadius = 190 * 0.36 * 1.24;

    let frame = 0;
    let last = performance.now();
    const started = last;
    let envelope = 0;
    let measured = false;
    let spinPhase = 0;
    let lastState: OrbState = stateRef.current;

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      if (document.hidden) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const elapsed = (now - started) / 1000;
      const s = stateRef.current;
      if (s !== lastState) {
        measured = false;
        lastState = s;
      }
      const raw = s === "speaking" ? outputLevel() : s === "listening" ? micLevel() : null;
      const d = drive({
        state: s,
        raw,
        envelope,
        elapsed,
        sinceFlare: (now - flareAtRef.current) / 1000,
        measured,
        dt,
      });
      envelope = d.envelope;
      measured = d.measured;
      const level = d.level;

      const motion = MOTION[s];
      spinPhase += dt * (reduceMotion ? 0 : motion.spin);
      const palette = paletteFor(darkRef.current);
      const accent = s === "error" ? palette.inkSoft : BRAND;
      const active = s === "speaking" || s === "listening" || s === "thinking";

      ctx.clearRect(0, 0, extent, extent);

      // Glow: the voice's footprint behind everything.
      const glowStrength =
        s === "speaking"
          ? 0.12 + level * 0.4
          : s === "listening"
            ? 0.06 + level * 0.25
            : s === "thinking"
              ? 0.08 + (Math.sin(elapsed * 9) * 0.5 + 0.5) * 0.06
              : 0;
      if (glowStrength > 0) {
        const g = ctx.createRadialGradient(centre, centre, core * 0.6, centre, centre, core * 1.75);
        g.addColorStop(0, hexAlpha(accent, glowStrength));
        g.addColorStop(1, hexAlpha(accent, 0));
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, extent, extent);
      }

      // Particle ring.
      const breathe = reduceMotion ? 0 : Math.sin(elapsed * 1.4) * 2;
      const churn = s === "thinking" && !reduceMotion ? Math.sin(elapsed * 9) * 4 : 0;
      for (const p of particles) {
        const angle = p.angle + spinPhase * p.spin * 10;
        // Speaking pushes outward in a travelling wave; listening draws inward.
        const wave = 0.6 + 0.4 * Math.sin(angle * 3 - elapsed * 5 + p.phase);
        const push =
          s === "speaking" ? level * 26 * wave : s === "listening" ? -level * 10 * wave : 0;
        const r = (ringRadius + p.offset + breathe + churn + push) * scale;
        const x = centre + Math.cos(angle) * r;
        const y = centre + Math.sin(angle) * r;
        const lit = active ? Math.min(1, level * 1.4 + (s === "thinking" ? 0.5 : 0.2)) : 0;
        const colour = lit > 0 ? accent : palette.ink;
        const alpha = motion.alpha * (lit > 0 ? 0.45 + lit * 0.55 : 1);
        ctx.fillStyle = hexAlpha(colour, alpha);
        ctx.beginPath();
        ctx.arc(x, y, p.radius * scale * (1 + level * 0.6), 0, TAU);
        ctx.fill();
      }

      // Core: paper disc with an ink edge that warms when active.
      const coreRadius =
        core * (1 + (reduceMotion ? 0 : Math.sin(elapsed * 1.4) * 0.012) + level * 0.05);
      ctx.beginPath();
      ctx.arc(centre, centre, coreRadius, 0, TAU);
      ctx.fillStyle = palette.card;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = active ? accent : palette.ink;
      ctx.stroke();

      // Thinking: a short arc travelling around the core edge.
      if (s === "thinking") {
        ctx.beginPath();
        ctx.arc(centre, centre, coreRadius + 5, elapsed * 3, elapsed * 3 + 0.9);
        ctx.lineWidth = 2;
        ctx.strokeStyle = hexAlpha(accent, 0.9);
        ctx.stroke();
      }
    };

    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [size]);

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Talk to the assistant"
      data-state={state}
      style={{
        position: "relative",
        width: size,
        height: size,
        padding: 0,
        border: "none",
        background: "transparent",
        cursor: "pointer",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: -overhang(size),
          width: size + 2 * overhang(size),
          height: size + 2 * overhang(size),
          pointerEvents: "none",
        }}
      />
      <span style={{ position: "relative", zIndex: 1 }}>{children}</span>
    </button>
  );
}
