import { useCallback, useEffect, useRef, useState } from "react";

import { isSameDay } from "@/lib/dates";
import type { FocusEntry } from "@/types";

export type FocusMode = "focus" | "break";

interface Args {
  focusLog: FocusEntry[];
  persistFocus: (next: FocusEntry[]) => void;
  /** Spoken cue at block boundaries; the caller decides whether voice is on. */
  announce: (text: string) => void;
  /** Current time from the app clock, for "today" grouping. */
  now: number;
}

export type FocusTimer = ReturnType<typeof useFocusTimer>;

const beep = () => {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.connect(g);
    g.connect(ctx.destination);
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
    o.start();
    o.stop(ctx.currentTime + 0.65);
  } catch {
    /* audio unavailable */
  }
};

/** Pomodoro-style focus/break timer. Completed focus blocks are logged; breaks are not. */
export function useFocusTimer({ focusLog, persistFocus, announce, now }: Args) {
  const [focusMins, setFocusMins] = useState(25);
  const [breakMins, setBreakMins] = useState(5);
  const [mode, setMode] = useState<FocusMode>("focus");
  const [running, setRunning] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const endRef = useRef<number>(0);

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      const left = Math.max(0, Math.round((endRef.current - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left > 0) return;
      beep();
      if (mode === "focus") {
        persistFocus([...focusLog, { ts: new Date().toISOString(), mins: focusMins }]);
        announce(`Focus block done. Take ${breakMins} minutes.`);
        setMode("break");
        endRef.current = Date.now() + breakMins * 60_000;
        setSecondsLeft(breakMins * 60);
      } else {
        announce("Break's over. Back to it.");
        setMode("focus");
        setRunning(false);
        setSecondsLeft(focusMins * 60);
      }
    }, 500);
    return () => clearInterval(t);
  }, [running, mode, focusMins, breakMins, focusLog, persistFocus, announce]);

  const start = useCallback(() => {
    endRef.current = Date.now() + secondsLeft * 1000;
    setRunning(true);
  }, [secondsLeft]);

  const pause = useCallback(() => setRunning(false), []);

  const reset = useCallback(() => {
    setRunning(false);
    setMode("focus");
    setSecondsLeft(focusMins * 60);
  }, [focusMins]);

  const applyPreset = useCallback(
    (f: number, b: number) => {
      setFocusMins(f);
      setBreakMins(b);
      if (!running) {
        setMode("focus");
        setSecondsLeft(f * 60);
      }
    },
    [running],
  );

  /** Start a focus block of a given length immediately (used by the assistant). */
  const startBlock = useCallback((minutes: number) => {
    endRef.current = Date.now() + minutes * 60_000;
    setFocusMins(minutes);
    setSecondsLeft(minutes * 60);
    setMode("focus");
    setRunning(true);
  }, []);

  const todayBlocks = focusLog.filter((f) => isSameDay(f.ts, now));
  const totalMins = focusLog.reduce((s, f) => s + (f.mins || 0), 0);

  return {
    focusMins,
    breakMins,
    mode,
    running,
    secondsLeft,
    start,
    pause,
    reset,
    applyPreset,
    startBlock,
    todayBlocks,
    totalMins,
  };
}
