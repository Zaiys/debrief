import { SECTION_IDS } from "@/app/useNavigation";
import type { WeeklySummary } from "@/engine/weekly";
import { INTERVALS, type MasteryBand } from "@/engine/scheduler";
import type { DayBar } from "@/features/progress/useProgress";
import { C, mono } from "@/theme";
import type { Reviewable } from "@/types";

import { Eyebrow } from "../ui/atoms";
import { panel } from "../ui/styles";

interface BarsProps {
  days: DayBar[];
  height: number;
  barHeight: number;
}

/** Simple activity bars, one per day. */
export function DayBars({ days, height, barHeight }: BarsProps) {
  const max = Math.max(1, ...days.map((d) => d.n));
  return (
    <div style={{ display: "flex", alignItems: "flex-end", gap: 4, height }}>
      {days.map((d, i) => (
        <div
          key={i}
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 3,
            height: "100%",
            justifyContent: "flex-end",
          }}
        >
          <div
            style={{
              width: "100%",
              maxWidth: 22,
              borderRadius: "3px 3px 0 0",
              background: d.n ? C.accent : C.line,
              height: Math.max(4, (d.n / max) * barHeight),
            }}
          />
          <span style={{ ...mono, fontSize: 11, color: C.inkSoft }}>{d.label}</span>
        </div>
      ))}
    </div>
  );
}

export function ActivityChart({ days }: { days: DayBar[] }) {
  return (
    <div style={{ marginTop: 20 }}>
      <Eyebrow>Last 14 days</Eyebrow>
      <div style={{ ...panel, padding: "10px 12px" }}>
        <DayBars days={days} height={60} barHeight={52} />
      </div>
    </div>
  );
}

interface PairProps {
  label: string;
  a: number | null;
  b: number | null;
  unit?: string;
}

/** This week against last week as two bars. */
function Pair({ label, a, b, unit }: PairProps) {
  const max = Math.max(1, a || 0, b || 0);
  const bar = (v: number | null, color: string) => (
    <div
      style={{
        flex: 1,
        height: 10,
        background: C.cardDeep,
        border: `1px solid ${C.line}`,
        borderRadius: 999,
        overflow: "hidden",
      }}
    >
      <div style={{ width: ((v || 0) / max) * 100 + "%", height: "100%", background: color }} />
    </div>
  );
  const fmt = (v: number | null) => (v === null || v === undefined ? "—" : v + (unit || ""));
  return (
    <div style={{ marginBottom: 10 }}>
      <div
        style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: C.inkSoft }}
      >
        <span>{label}</span>
        <span style={{ ...mono, fontSize: 11, color: C.ink }}>
          {fmt(a)} <span style={{ color: C.inkSoft }}>· last {fmt(b)}</span>
        </span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 3, marginTop: 4 }}>
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>{bar(a, C.accent)}</div>
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>{bar(b, C.line)}</div>
      </div>
    </div>
  );
}

const trend = (a: number | null, b: number | null) =>
  a === null || b === null ? "" : a > b ? " ↑" : a < b ? " ↓" : " →";

interface RetroProps {
  weekly: WeeklySummary;
  streak: number;
  longestStreak: number;
}

/** The weekly retrospective: the last 7 days against the 7 before, in counts. */
export function WeeklyRetro({ weekly, streak, longestStreak }: RetroProps) {
  const w = weekly;
  const cell = { ...mono, fontSize: 11, color: C.inkSoft } as const;
  return (
    <div id={SECTION_IDS.retro} style={{ marginTop: 20 }}>
      <Eyebrow>This week — the last 7 days against the 7 before</Eyebrow>
      <div style={{ ...panel, padding: "12px 14px" }}>
        <div style={{ marginBottom: 12 }}>
          <DayBars days={w.daily} height={54} barHeight={36} />
        </div>
        <Pair
          label={`reviews done · ${w.stillDue} still due now`}
          a={w.reviewsDone}
          b={w.reviewsLast}
        />
        <Pair
          label={"recall rate" + trend(w.recall, w.recallLast)}
          a={w.recall}
          b={w.recallLast}
          unit="%"
        />
        <Pair
          label={"calibration" + trend(w.calib, w.calibLast)}
          a={w.calib}
          b={w.calibLast}
          unit="%"
        />
        <Pair label="focus minutes" a={w.focusMins} b={w.focusLast} />
        <div
          style={{
            borderTop: `1px dashed ${C.line}`,
            paddingTop: 10,
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
            gap: 10,
            fontSize: 13,
          }}
        >
          <div>
            <div style={cell}>weakest topic</div>
            <div style={{ color: C.ink }}>
              {w.weakest
                ? `${w.weakest.title} — ${w.weakest.fails ? w.weakest.fails + " fail" + (w.weakest.fails === 1 ? "" : "s") : ""}${w.weakest.fails && w.weakest.gaps ? ", " : ""}${w.weakest.gaps ? w.weakest.gaps + " open gap" + (w.weakest.gaps === 1 ? "" : "s") : ""}`
                : "nothing struggled this week"}
            </div>
          </div>
          <div>
            <div style={cell}>strongest climb</div>
            <div style={{ color: C.ink }}>
              {w.climb
                ? `${w.climb.title} — +${w.climb.gain} level${w.climb.gain === 1 ? "" : "s"}, now level ${w.climb.level + 1}`
                : "no level gains yet"}
            </div>
          </div>
          <div>
            <div style={cell}>decisions faced</div>
            <div style={{ color: C.ink }}>
              {w.decisions.length
                ? w.decisions.map((d, i) => (
                    <div key={i}>
                      ⚖ {d.title} — <span style={{ ...mono, fontSize: 11 }}>{d.verdict}</span>
                    </div>
                  ))
                : "none this week"}
            </div>
          </div>
          <div>
            <div style={cell}>streak</div>
            <div style={{ color: C.ink }}>
              {streak} day{streak === 1 ? "" : "s"}
              {streak > 0 && streak >= longestStreak
                ? " — your longest yet"
                : ` · longest ${longestStreak}`}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const BANDS: ReadonlyArray<{ k: MasteryBand; label: string; color: string }> = [
  { k: "mastered", label: "Mastered (30–60d intervals)", color: C.ok },
  { k: "solid", label: "Solid (7–14d)", color: C.accent },
  { k: "learning", label: "Learning (1–4d)", color: C.rec },
  { k: "new", label: "Not yet reviewed", color: C.line },
];

interface LadderProps {
  mastery: Record<MasteryBand, number>;
  total: number;
  strongest: Reviewable[];
}

/** How deep each topic sits in memory, by ladder position. */
export function StrengthLadder({ mastery, total, strongest }: LadderProps) {
  return (
    <>
      <div style={{ marginTop: 20 }}>
        <Eyebrow>Knowledge strength — how deep each topic sits in memory</Eyebrow>
        {BANDS.map((row) => (
          <div
            key={row.k}
            style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}
          >
            <span
              style={{ fontSize: 12, color: C.inkSoft, width: 190, maxWidth: "45%", flexShrink: 0 }}
            >
              {row.label}
            </span>
            <div
              style={{
                flex: 1,
                height: 10,
                background: C.card,
                border: `1px solid ${C.line}`,
                borderRadius: 999,
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  width: (total ? (mastery[row.k] / total) * 100 : 0) + "%",
                  height: "100%",
                  background: row.color,
                }}
              />
            </div>
            <span style={{ ...mono, fontSize: 11, color: C.ink, width: 24, textAlign: "right" }}>
              {mastery[row.k]}
            </span>
          </div>
        ))}
      </div>
      {strongest.length > 0 && (
        <div style={{ marginTop: 20 }}>
          <Eyebrow color={C.ok}>Strongest topics — earned, not given</Eyebrow>
          {strongest.map((r) => (
            <div
              key={r.key}
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 10,
                padding: "7px 2px",
                borderBottom: `1px dashed ${C.line}`,
                fontSize: 13,
              }}
            >
              <span>{r.title}</span>
              <span style={{ ...mono, fontSize: 11, color: C.ok, flexShrink: 0 }}>
                {INTERVALS[Math.max(0, r.sr.idx)]}d interval
              </span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
