import { describe, expect, it } from "vitest";

import { DAY } from "@/lib/dates";
import { item, review } from "@/test/fixtures";

import { computeWeekly } from "./weekly";

describe("computeWeekly — retrospective from stored records", () => {
  const now = Date.UTC(2026, 7, 23, 12); // a Sunday noon
  const ago = (d: number) => new Date(now - d * DAY + 3_600_000).toISOString();

  const items = [
    item({
      id: 1,
      text: "Routine activity theory",
      sr: { idx: 3, due: now + DAY },
      reviews: [
        review({ ok: true, grade: "good", pred: true, ts: ago(1) }),
        review({ ok: true, grade: "easy", pred: true, ts: ago(3) }),
        review({ ok: false, grade: "again", pred: true, ts: ago(9) }),
      ],
    }),
    item({
      id: 2,
      text: "Deterrence",
      sr: { idx: 0, due: now - DAY },
      gaps: [
        { text: "a", done: false, ts: "" },
        { text: "b", done: false, ts: "" },
      ],
      reviews: [
        review({ ok: false, grade: "again", pred: true, ts: ago(2) }),
        review({ ok: false, grade: "hard", pred: false, ts: ago(5) }),
      ],
    }),
    item({
      id: 3,
      text: "Sell the bike",
      status: "decision",
      decision: {
        expect: "x",
        resolveAt: 0,
        outcome: "sold",
        verdict: "called",
        resolvedAt: ago(4),
      },
    }),
  ];
  const focusLog = [
    { ts: ago(1), mins: 25 },
    { ts: ago(2), mins: 50 },
    { ts: ago(10), mins: 25 },
  ];

  it("splits this week from last and counts reviews, recall, calibration, focus", () => {
    const w = computeWeekly({ items, books: [], focusLog, now });
    expect(w.reviewsDone).toBe(4); // ago 1,2,3,5
    expect(w.reviewsLast).toBe(1); // ago 9
    expect(w.recall).toBe(50); // 2 of 4 ok
    expect(w.recallLast).toBe(0);
    expect(w.calib).toBe(75); // preds: T/ok, T/fail, T/ok, F/fail → 3 of 4 matched
    expect(w.focusMins).toBe(75);
    expect(w.focusLast).toBe(25);
    expect(w.stillDue).toBe(1); // Deterrence is due now
    expect(w.daily).toHaveLength(7);
  });

  it("names the weakest topic and the strongest climb, lists decisions with verdicts", () => {
    const w = computeWeekly({ items, books: [], focusLog, now });
    expect(w.weakest?.title).toBe("Deterrence"); // again + hard + 2 open gaps
    expect(w.climb?.title).toBe("Routine activity theory"); // easy(+2) then good(+1) this week = 3
    expect(w.climb?.gain).toBe(3);
    expect(w.decisions).toEqual([{ title: "Sell the bike", verdict: "called" }]);
  });

  it("is null-safe on an empty week", () => {
    const w = computeWeekly({ items: [], books: [], focusLog: [], now });
    expect(w.recall).toBeNull();
    expect(w.calib).toBeNull();
    expect(w.weakest).toBeNull();
    expect(w.climb).toBeNull();
    expect(w.reviewsDone).toBe(0);
  });
});
