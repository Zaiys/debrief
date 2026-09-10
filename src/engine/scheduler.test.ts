import { describe, expect, it } from "vitest";

import { DAY } from "@/lib/dates";
import { item, noteReviewable, rawItem, review, sr } from "@/test/fixtures";

import { INTERVALS, computeReviewables, gradeDays, weaknessScore } from "./scheduler";

const at = (idx: number) => ({ sr: sr(idx) });
const TOP = INTERVALS.length - 1; // 6 → 60 days

describe("gradeDays — spaced repetition scheduler", () => {
  it("'again' always resets to idx 0, 1 day — from every position", () => {
    for (const idx of [-1, 0, 1, 3, TOP]) {
      expect(gradeDays(at(idx), "again")).toEqual({ idx: 0, days: 1 });
    }
  });

  it("'hard' keeps the level and halves the interval (never below 1 day)", () => {
    expect(gradeDays(at(-1), "hard")).toEqual({ idx: 0, days: 1 }); // unreviewed clamps to level 0
    expect(gradeDays(at(0), "hard")).toEqual({ idx: 0, days: 1 }); // 1d → max(1, round(0.5)) = 1
    expect(gradeDays(at(1), "hard")).toEqual({ idx: 1, days: 1 }); // 2d → 1
    expect(gradeDays(at(3), "hard")).toEqual({ idx: 3, days: 4 }); // 7d → round(3.5) = 4
    expect(gradeDays(at(TOP), "hard")).toEqual({ idx: TOP, days: 30 }); // 60d → 30
  });

  it("'good' advances one level with that level's interval", () => {
    expect(gradeDays(at(-1), "good")).toEqual({ idx: 0, days: INTERVALS[0] });
    expect(gradeDays(at(0), "good")).toEqual({ idx: 1, days: INTERVALS[1] });
    expect(gradeDays(at(4), "good")).toEqual({ idx: 5, days: INTERVALS[5] });
  });

  it("'good' caps at the top interval", () => {
    expect(gradeDays(at(TOP - 1), "good")).toEqual({ idx: TOP, days: 60 });
    expect(gradeDays(at(TOP), "good")).toEqual({ idx: TOP, days: 60 });
  });

  it("'easy' jumps two levels with that level's interval", () => {
    expect(gradeDays(at(-1), "easy")).toEqual({ idx: 1, days: INTERVALS[1] });
    expect(gradeDays(at(0), "easy")).toEqual({ idx: 2, days: INTERVALS[2] });
    expect(gradeDays(at(3), "easy")).toEqual({ idx: 5, days: INTERVALS[5] });
  });

  it("'easy' caps at the top interval from both boundary positions", () => {
    expect(gradeDays(at(TOP - 2), "easy")).toEqual({ idx: TOP, days: 60 });
    expect(gradeDays(at(TOP - 1), "easy")).toEqual({ idx: TOP, days: 60 });
    expect(gradeDays(at(TOP), "easy")).toEqual({ idx: TOP, days: 60 });
  });
});

describe("review eligibility — computeReviewables", () => {
  it("raw notes are not reviewable; rebuilding makes them reviewable and due immediately", () => {
    const raw = rawItem({ id: 1, text: "raw capture" });
    expect(computeReviewables([raw], [])).toEqual([]);

    const rebuilt = item({ ...raw, status: "rebuilt", rebuild: "my own words" });
    const revs = computeReviewables([rebuilt], []);
    expect(revs).toHaveLength(1);
    expect(revs[0].kind).toBe("note");
    expect(revs[0].key).toBe("n1");
    expect(revs[0].sr).toEqual({ idx: -1, due: 0 }); // never reviewed → due now
  });

  it("decisions become due exactly at resolveAt", () => {
    const now = 1_700_000_000_000;
    const dec = (resolveAt: number) =>
      item({
        id: 2,
        text: "choice",
        status: "decision",
        rebuild: "",
        decision: { expect: "X happens", resolveAt },
      });
    const dueList = (resolveAt: number) =>
      computeReviewables([dec(resolveAt)], []).filter((x) => x.sr.due <= now);

    expect(computeReviewables([dec(now + 1)], [])).toHaveLength(1); // in the queue…
    expect(dueList(now + 1)).toHaveLength(0); // …but not yet due
    expect(dueList(now)).toHaveLength(1); // due exactly at resolveAt
    expect(dueList(now - 1)).toHaveLength(1); // and after
  });

  it("tutored (taught: true) dumps behave like raw notes — never reviewable until rebuilt", () => {
    const taught = rawItem({
      id: 8,
      text: "Bayes' theorem\nQ: explain Bayes' theorem",
      taught: true,
    });
    expect(computeReviewables([taught], [])).toEqual([]);

    const rebuilt = item({
      ...taught,
      status: "rebuilt",
      rebuild: "my own words, after verifying",
    });
    const revs = computeReviewables([rebuilt], []);
    expect(revs).toHaveLength(1);
    expect(revs[0].sr).toEqual({ idx: -1, due: 0 });
  });

  it("resolved decisions leave the queue entirely", () => {
    const resolved = item({
      id: 3,
      text: "choice",
      status: "decision",
      rebuild: "",
      decision: { expect: "X", resolveAt: 0, outcome: "X happened", verdict: "called" },
    });
    expect(computeReviewables([resolved], [])).toEqual([]);
  });

  it("cards run on their own sr clocks, independent of their note's", () => {
    const future = Date.now() + 30 * DAY;
    const note = item({
      id: 4,
      sr: { idx: 5, due: future }, // the note itself is far in the future
      cards: [
        { id: 41, q: "q1", a: "a1" }, // no sr → due now
        { id: 42, q: "q2", a: "a2", sr: { idx: 2, due: future + 1 } }, // its own clock
      ],
    });
    const revs = computeReviewables([note], []);
    expect(revs.find((x) => x.kind === "note")?.sr.due).toBe(future);
    expect(revs.find((x) => x.key === "c41")?.sr).toEqual({ idx: -1, due: 0 });
    expect(revs.find((x) => x.key === "c42")?.sr).toEqual({ idx: 2, due: future + 1 });
    const dueNow = revs.filter((x) => x.sr.due <= Date.now());
    expect(dueNow.map((x) => x.key)).toEqual(["c41"]); // only the fresh card is due
  });
});

describe("weaknessScore — drill/queue weighting", () => {
  it("baseline: mid-level item with clean history scores 1 + level deficit only", () => {
    // idx 3 of 6 → deficit 0.5 → 1 + 3*0.5 = 2.5
    expect(weaknessScore(noteReviewable(3))).toBeCloseTo(2.5);
  });

  it("never-reviewed items carry the full level deficit", () => {
    expect(weaknessScore(noteReviewable(-1))).toBeCloseTo(4); // 1 + 3*1
  });

  it("recent again/hard grades are the heaviest factor — they outrank everything else combined", () => {
    const failing = noteReviewable(3, {
      reviews: [review({ grade: "again" }), review({ grade: "again" }), review({ grade: "hard" })],
    });
    // 1 + 4*2.5 + 3*0.5 = 12.5
    expect(weaknessScore(failing)).toBeCloseTo(12.5);
    const maxWithoutFails = noteReviewable(-1, {
      gaps: [
        { text: "a", done: false, ts: "" },
        { text: "b", done: false, ts: "" },
        { text: "c", done: false, ts: "" },
      ],
      reviews: [review({ grade: "good", hints: 3 })],
    });
    // 1 + 0 + 3 + 2 + 1 = 7 — still below a single recent "again" streak
    expect(weaknessScore(failing)).toBeGreaterThan(weaknessScore(maxWithoutFails));
  });

  it("only the last 3 reviews count for failures, and open (not done) gaps count", () => {
    const oldFails = noteReviewable(3, {
      reviews: [
        review({ grade: "again" }),
        review({ grade: "good" }),
        review({ grade: "good" }),
        review({ grade: "good" }),
      ],
    });
    expect(weaknessScore(oldFails)).toBeCloseTo(2.5); // the "again" fell out of the window
    const gapped = noteReviewable(3, {
      gaps: [
        { text: "a", done: false, ts: "" },
        { text: "b", done: true, ts: "" },
      ],
    });
    expect(weaknessScore(gapped)).toBeCloseTo(2.5 + 2 * (1 / 3));
  });

  it("recorded hint usage is the lightest factor", () => {
    const hinted = noteReviewable(3, { reviews: [review({ grade: "good", hints: 2 })] });
    expect(weaknessScore(hinted)).toBeCloseTo(2.5 + 2 / 3);
  });
});
