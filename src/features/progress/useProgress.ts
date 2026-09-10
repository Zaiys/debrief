import { useMemo } from "react";

import { computeWeekly } from "@/engine/weekly";
import { masteryBand, type MasteryBand } from "@/engine/scheduler";
import { DAY, dayKey } from "@/lib/dates";
import type { DebriefStore } from "@/store/useDebriefStore";
import type { Reviewable } from "@/types";

interface Args {
  store: DebriefStore;
  reviewables: Reviewable[];
  /** Current time from the app clock. */
  now: number;
}

export type Progress = ReturnType<typeof useProgress>;

export interface DayBar {
  label: number;
  n: number;
}

/** Everything the Progress tab shows, derived from stored records. */
export function useProgress({ store, reviewables, now }: Args) {
  const { items, books, sessions, focusLog } = store;

  /** Count of logged actions per calendar day. */
  const activityDays = useMemo(() => {
    const m: Record<string, number> = {};
    const add = (ts: string | undefined) => {
      if (!ts) return;
      const k = dayKey(ts);
      m[k] = (m[k] || 0) + 1;
    };
    items.forEach((i) => {
      add(i.ts);
      (i.reviews || []).forEach((r) => add(r.ts));
    });
    books.forEach((b) =>
      b.chapters.forEach((c) => {
        add(c.ts);
        (c.reviews || []).forEach((r) => add(r.ts));
      }),
    );
    sessions.forEach((s) => add(s.ts));
    focusLog.forEach((f) => add(f.ts));
    return m;
  }, [items, books, sessions, focusLog]);

  const today = dayKey(now);
  const loggedToday = !!activityDays[today];

  const last14: DayBar[] = useMemo(
    () =>
      [...Array(14)].map((_, i) => {
        const d = new Date(now - (13 - i) * DAY);
        return { label: d.getDate(), n: activityDays[dayKey(d)] || 0 };
      }),
    [activityDays, now],
  );
  const maxActivity = Math.max(1, ...last14.map((d) => d.n));

  const streak = useMemo(() => {
    let s = 0;
    const offset = activityDays[today] ? 0 : 1;
    while (activityDays[dayKey(now - (offset + s) * DAY)]) s++;
    return s;
  }, [activityDays, today, now]);

  const longestStreak = useMemo(() => {
    const days = Object.keys(activityDays)
      .map((k) => {
        const [y, m, d] = k.split("-").map(Number);
        return new Date(y, m - 1, d).getTime();
      })
      .sort((a, b) => a - b);
    let best = 0;
    let run = 0;
    let prev: number | null = null;
    for (const t of days) {
      run = prev !== null && Math.round((t - prev) / DAY) === 1 ? run + 1 : 1;
      best = Math.max(best, run);
      prev = t;
    }
    return Math.max(best, streak);
  }, [activityDays, streak]);

  const allReviews = useMemo(
    () => [
      ...items.flatMap((i) => i.reviews || []),
      ...items.flatMap((i) => (i.cards || []).flatMap((c) => c.reviews || [])),
      ...books.flatMap((b) => b.chapters.flatMap((c) => c.reviews || [])),
    ],
    [items, books],
  );
  const reviewsToday = allReviews.filter((r) => r.ts && dayKey(r.ts) === today).length;

  const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : null);
  const recallRate = pct(allReviews.filter((r) => r.ok).length, allReviews.length);
  const predicted = allReviews.filter((r) => typeof r.pred === "boolean");
  const calibrationRate = pct(predicted.filter((r) => r.pred === r.ok).length, predicted.length);

  const decisionsResolved = items.filter((i) => i.status === "decision" && i.decision?.outcome);
  const judgmentRate = pct(
    decisionsResolved.filter((i) => i.decision?.verdict === "called").length,
    decisionsResolved.length,
  );

  const allGaps = [
    ...items.flatMap((i) => i.gaps || []),
    ...books.flatMap((b) => b.chapters.flatMap((c) => c.gaps || [])),
  ];
  const gapsClosed = allGaps.filter((g) => g.done).length;

  const mastery = useMemo(() => {
    const m: Record<MasteryBand, number> = { new: 0, learning: 0, solid: 0, mastered: 0 };
    reviewables.forEach((r) => m[masteryBand(r.sr.idx)]++);
    return m;
  }, [reviewables]);

  const strongest = useMemo(
    () =>
      [...reviewables]
        .filter((r) => r.sr.idx >= 0)
        .sort((a, b) => b.sr.idx - a.sr.idx)
        .slice(0, 3),
    [reviewables],
  );

  const totalFocusMins = focusLog.reduce((s, f) => s + (f.mins || 0), 0);

  const weekly = useMemo(
    () => computeWeekly({ items, books, focusLog, now }),
    [items, books, focusLog, now],
  );

  const rawNeverRebuilt = items.filter((i) => i.status === "raw" && !i.taught).length;
  const taughtOpen = items
    .filter((i) => i.status === "raw" && i.taught)
    .map((i) => {
      const qs = (i.text.match(/^Q: /gm) || []).length;
      return `${i.text.split("\n")[0].slice(0, 40)} (asked ${qs} time${qs === 1 ? "" : "s"}, never rebuilt)`;
    })
    .slice(0, 5);

  return {
    activityDays,
    loggedToday,
    last14,
    maxActivity,
    streak,
    longestStreak,
    allReviews,
    reviewsToday,
    recallRate,
    calibrationRate,
    decisionsResolved,
    judgmentRate,
    allGaps,
    gapsClosed,
    mastery,
    strongest,
    totalFocusMins,
    weekly,
    rawNeverRebuilt,
    taughtOpen,
  };
}
