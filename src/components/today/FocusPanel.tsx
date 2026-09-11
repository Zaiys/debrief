import { SECTION_IDS, type Navigation } from "@/app/useNavigation";
import type { FocusTimer } from "@/features/focus/useFocusTimer";
import { formatClock } from "@/lib/dates";
import { C, mono } from "@/theme";

import { Eyebrow } from "../ui/atoms";
import { chip, panel, solid } from "../ui/styles";

interface Props {
  focus: FocusTimer;
  // Navigation is accepted for symmetry with the other panels; the section is addressed by id.
  nav?: Navigation;
}

const PRESETS: ReadonlyArray<[number, number]> = [
  [25, 5],
  [50, 10],
  [90, 15],
];

const clamp = (v: string, lo: number, hi: number) => Math.max(lo, Math.min(hi, Number(v) || lo));

/** The focus/break timer with presets and today's tally. */
export function FocusPanel({ focus }: Props) {
  const isFocus = focus.mode === "focus";
  const fresh = focus.secondsLeft === focus.focusMins * 60 && isFocus;
  return (
    <section id={SECTION_IDS.focus} style={{ order: 2, marginTop: 28 }}>
      <Eyebrow>Focus timer</Eyebrow>
      <div
        style={{
          background: isFocus ? C.card : C.okSoft,
          border: `2px solid ${isFocus ? C.ink : C.ok}`,
          borderRadius: 14,
          padding: "22px 20px",
          textAlign: "center",
        }}
      >
        <div style={{ ...mono, fontSize: 11, color: isFocus ? C.accent : C.ok }}>
          {isFocus ? "FOCUS BLOCK" : "BREAK — step away from the screen"}
        </div>
        <div
          style={{
            fontSize: 72,
            fontWeight: 800,
            letterSpacing: "-0.03em",
            lineHeight: 1.1,
            color: C.ink,
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {formatClock(focus.secondsLeft)}
        </div>
        <div
          style={{
            display: "flex",
            gap: 8,
            justifyContent: "center",
            marginTop: 14,
            flexWrap: "wrap",
          }}
        >
          {!focus.running ? (
            <button
              type="button"
              onClick={focus.start}
              style={{ ...solid(C.accent, C.onAccent, "12px 30px"), fontSize: 15 }}
            >
              {fresh ? "Start" : "Resume"}
            </button>
          ) : (
            <button
              type="button"
              onClick={focus.pause}
              style={{ ...solid(C.ink, C.bg, "12px 30px"), fontSize: 15 }}
            >
              Pause
            </button>
          )}
          <button
            type="button"
            onClick={focus.reset}
            style={chip({ color: C.ink, padding: "12px 16px", radius: 8 })}
          >
            reset
          </button>
        </div>
      </div>

      <div style={{ marginTop: 16 }}>
        <Eyebrow>Presets — focus / break</Eyebrow>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          {PRESETS.map(([f, b]) => {
            const on = focus.focusMins === f && focus.breakMins === b;
            return (
              <button
                key={f}
                type="button"
                onClick={() => focus.applyPreset(f, b)}
                style={chip({
                  color: on ? C.accent : C.line,
                  bg: on ? C.accentSoft : C.card,
                  fg: on ? C.accent : C.ink,
                  padding: "8px 14px",
                  radius: 8,
                })}
              >
                {f} / {b}
              </button>
            );
          })}
          <div style={{ display: "flex", gap: 4, alignItems: "center", marginLeft: 4 }}>
            <input
              type="number"
              min="1"
              max="180"
              value={focus.focusMins}
              aria-label="Focus minutes"
              onChange={(e) => focus.applyPreset(clamp(e.target.value, 1, 180), focus.breakMins)}
              style={{
                width: 52,
                border: `1px solid ${C.line}`,
                borderRadius: 6,
                padding: "7px 6px",
                fontSize: 13,
                background: C.card,
                color: C.ink,
                textAlign: "center",
              }}
            />
            <span style={{ color: C.inkSoft, fontSize: 12 }}>/</span>
            <input
              type="number"
              min="1"
              max="60"
              value={focus.breakMins}
              aria-label="Break minutes"
              onChange={(e) => focus.applyPreset(focus.focusMins, clamp(e.target.value, 1, 60))}
              style={{
                width: 52,
                border: `1px solid ${C.line}`,
                borderRadius: 6,
                padding: "7px 6px",
                fontSize: 13,
                background: C.card,
                color: C.ink,
                textAlign: "center",
              }}
            />
            <span style={{ ...mono, fontSize: 11, color: C.inkSoft }}>min</span>
          </div>
        </div>
      </div>

      <div
        style={{
          ...panel,
          marginTop: 18,
          padding: "12px 16px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 10,
          flexWrap: "wrap",
        }}
      >
        <div>
          <Eyebrow>Today</Eyebrow>
          <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
            {focus.todayBlocks.length === 0 ? (
              <span style={{ fontSize: 13, color: C.inkSoft }}>No blocks yet — one 25 counts.</span>
            ) : (
              focus.todayBlocks.map((f, i) => (
                <span
                  key={i}
                  title={f.mins + " min"}
                  style={{
                    width: 14,
                    height: 14,
                    borderRadius: "50%",
                    background: C.accent,
                    display: "inline-block",
                  }}
                />
              ))
            )}
          </div>
        </div>
        <div style={{ ...mono, fontSize: 11, color: C.inkSoft, textAlign: "right" }}>
          {focus.todayBlocks.reduce((s, f) => s + f.mins, 0)} min today
          <br />
          {focus.totalMins} min all-time
        </div>
      </div>
    </section>
  );
}
