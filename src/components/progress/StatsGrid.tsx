import type { Progress } from "@/features/progress/useProgress";
import { C, mono } from "@/theme";

interface Props {
  progress: Progress;
  sessionCount: number;
  booksFinished: number;
  pagesRead: number;
  focusBlocks: number;
}

const tile = {
  background: C.card,
  border: `1px solid ${C.line}`,
  borderRadius: 10,
  padding: "14px 16px",
} as const;
const big = { fontSize: 34, fontWeight: 800, lineHeight: 1 } as const;
const label = { ...mono, fontSize: 11, marginTop: 6, color: C.inkSoft } as const;

const rateColor = (v: number | null, good: number) =>
  v === null ? C.inkSoft : v >= good ? C.ok : C.rec;
const fmt = (v: number | null) => (v === null ? "—" : v + "%");

/** Headline numbers. Every one is earned from real learning; there are no points or badges. */
export function StatsGrid({
  progress: p,
  sessionCount,
  booksFinished,
  pagesRead,
  focusBlocks,
}: Props) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
        gap: 10,
      }}
    >
      <div
        style={{ background: C.accent, color: C.onAccent, borderRadius: 14, padding: "14px 16px" }}
      >
        <div style={big}>{p.streak}</div>
        <div style={{ ...mono, fontSize: 11, marginTop: 6, opacity: 0.75 }}>day streak</div>
      </div>
      <div style={tile}>
        <div style={{ ...big, color: C.accent }}>{p.allReviews.length}</div>
        <div style={label}>reviews done</div>
      </div>
      <div style={tile}>
        <div style={{ ...big, color: rateColor(p.recallRate, 70) }}>{fmt(p.recallRate)}</div>
        <div style={label}>recall rate</div>
      </div>
      <div style={tile}>
        <div style={{ ...big, color: rateColor(p.calibrationRate, 75) }}>
          {fmt(p.calibrationRate)}
        </div>
        <div style={label}>calibration — do you know what you know?</div>
      </div>
      <div style={tile}>
        <div style={{ ...big, color: rateColor(p.judgmentRate, 60) }}>{fmt(p.judgmentRate)}</div>
        <div style={label}>
          ⚖ judgment — {p.decisionsResolved.length} decision
          {p.decisionsResolved.length === 1 ? "" : "s"} faced
        </div>
      </div>
      <div style={tile}>
        <div style={{ ...big, color: C.ok }}>
          {p.gapsClosed}
          <span style={{ fontSize: 16, color: C.inkSoft }}>/{p.allGaps.length}</span>
        </div>
        <div style={label}>gaps closed</div>
      </div>
      <div style={tile}>
        <div style={{ ...big, color: C.ink }}>{sessionCount}</div>
        <div style={label}>debrief sessions</div>
      </div>
      <div style={tile}>
        <div style={{ ...big, color: C.ok }}>{pagesRead}</div>
        <div style={label}>pages read · {booksFinished} finished</div>
      </div>
      <div style={tile}>
        <div style={{ ...big, color: C.accent }}>{p.totalFocusMins}</div>
        <div style={label}>focus minutes · {focusBlocks} blocks</div>
      </div>
    </div>
  );
}
