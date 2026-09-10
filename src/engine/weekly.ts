import { DAY } from "@/lib/dates";
import type { Book, FocusEntry, Grade, Item, ReviewRecord, Reviewable } from "@/types";

import { computeReviewables, gapsOf, reviewRecordsOf } from "./scheduler";

export interface WeeklyDay {
  label: number;
  n: number;
}

export interface WeeklyDecision {
  title: string;
  verdict: string;
}

export interface WeeklyWeakest {
  title: string;
  fails: number;
  gaps: number;
  score: number;
}

export interface WeeklyClimb {
  title: string;
  gain: number;
  level: number;
}

export interface WeeklySummary {
  reviewsDone: number;
  reviewsLast: number;
  stillDue: number;
  daily: WeeklyDay[];
  recall: number | null;
  recallLast: number | null;
  calib: number | null;
  calibLast: number | null;
  decisions: WeeklyDecision[];
  focusMins: number;
  focusLast: number;
  weakest: WeeklyWeakest | null;
  climb: WeeklyClimb | null;
}

interface WeeklyInput {
  items?: Item[];
  books?: Book[];
  focusLog?: FocusEntry[];
  now?: number;
}

const failWeight = (grade: Grade) => (grade === "again" ? 1 : grade === "hard" ? 0.5 : 0);

/** Retrospective over stored records: the rolling last 7 days against the 7 before. */
export const computeWeekly = ({
  items = [],
  books = [],
  focusLog = [],
  now = Date.now(),
}: WeeklyInput): WeeklySummary => {
  const W = 7 * DAY;
  const inThis = (ts: string) => {
    const t = new Date(ts).getTime();
    return t > now - W && t <= now;
  };
  const inLast = (ts: string) => {
    const t = new Date(ts).getTime();
    return t > now - 2 * W && t <= now - W;
  };

  const revs = computeReviewables(items, books);
  const all = revs.flatMap((r) =>
    reviewRecordsOf(r)
      .filter((x) => x.ts)
      .map((x) => ({ ...x, r })),
  );
  const thisW = all.filter((x) => inThis(x.ts));
  const lastW = all.filter((x) => inLast(x.ts));

  const pct = (arr: ReviewRecord[], pred: (x: ReviewRecord) => boolean): number | null =>
    arr.length ? Math.round((arr.filter(pred).length / arr.length) * 100) : null;
  const calibOf = (arr: ReviewRecord[]) =>
    pct(
      arr.filter((x) => typeof x.pred === "boolean"),
      (x) => x.pred === x.ok,
    );

  // Due-ness cannot be replayed historically, so "still due" means due right now.
  const stillDue = revs.filter((r) => r.kind !== "decision" && r.sr.due <= now).length;

  const daily: WeeklyDay[] = [...Array(7)].map((_, i) => {
    const dayStart = new Date(now - (6 - i) * DAY);
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(dayStart);
    dayEnd.setHours(23, 59, 59, 999);
    return {
      label: dayStart.getDate(),
      n: all.filter((x) => {
        const t = new Date(x.ts).getTime();
        return t >= dayStart.getTime() && t <= dayEnd.getTime();
      }).length,
    };
  });

  const decisions: WeeklyDecision[] = items
    .filter(
      (i) =>
        i.status === "decision" &&
        i.decision &&
        i.decision.resolvedAt &&
        inThis(i.decision.resolvedAt),
    )
    .map((i) => ({ title: i.text.slice(0, 60), verdict: i.decision?.verdict || "—" }));

  const sumMins = (pred: (ts: string) => boolean) =>
    focusLog.filter((f) => pred(f.ts)).reduce((s, f) => s + (f.mins || 0), 0);

  // Weakest topic: most again/hard this week, then most open gaps.
  let weakest: WeeklyWeakest | null = null;
  revs
    .filter((r) => r.kind !== "decision")
    .forEach((r) => {
      const recs = reviewRecordsOf(r).filter((x) => x.ts && inThis(x.ts));
      const fails = recs.reduce((s, x) => s + failWeight(x.grade), 0);
      const gaps = gapsOf(r).filter((g) => !g.done).length;
      const score = fails * 2 + gaps;
      if (score > 0 && (!weakest || score > weakest.score)) {
        weakest = { title: r.title.slice(0, 60), fails, gaps, score };
      }
    });

  // Strongest climb: ladder levels gained this week (good +1, easy +2) since the last "again".
  let climb: WeeklyClimb | null = null;
  revs
    .filter((r) => r.kind !== "decision")
    .forEach((r: Reviewable) => {
      const recs = reviewRecordsOf(r)
        .filter((x) => x.ts && inThis(x.ts))
        .sort((a, b) => new Date(a.ts).getTime() - new Date(b.ts).getTime());
      let gain = 0;
      recs.forEach((x) => {
        if (x.grade === "again") gain = 0;
        else if (x.grade === "good") gain += 1;
        else if (x.grade === "easy") gain += 2;
      });
      gain = Math.min(gain, Math.max(0, r.sr.idx + 1));
      if (gain > 0 && (!climb || gain > climb.gain)) {
        climb = { title: r.title.slice(0, 60), gain, level: r.sr.idx };
      }
    });

  return {
    reviewsDone: thisW.length,
    reviewsLast: lastW.length,
    stillDue,
    daily,
    recall: pct(thisW, (x) => x.ok),
    recallLast: pct(lastW, (x) => x.ok),
    calib: calibOf(thisW),
    calibLast: calibOf(lastW),
    decisions,
    focusMins: sumMins(inThis),
    focusLast: sumMins(inLast),
    weakest,
    climb,
  };
};
