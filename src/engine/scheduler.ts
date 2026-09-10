import { cardKey, chapterKey, decisionKey, noteKey } from "@/lib/keys";
import type { Book, Gap, Grade, Item, ReviewRecord, Reviewable, SR } from "@/types";

/** Days between successive reviews. A grade moves the item along this ladder. */
export const INTERVALS = [1, 2, 4, 7, 14, 30, 60] as const;

const TOP = INTERVALS.length - 1;

/** Never reviewed → due now. */
export const srOf = (x: { sr?: SR }): SR => x.sr || { idx: -1, due: 0 };

/**
 * Everything that can appear in the review queue.
 *
 * Raw captures are excluded on purpose: only a note that has been rebuilt from
 * memory earns a first review. Chapter recaps and self-written cards count as
 * rebuilds and are eligible immediately.
 */
export const computeReviewables = (items: Item[], books: Book[]): Reviewable[] => [
  ...items
    .filter((i) => i.sr || i.status === "rebuilt")
    .map((i): Reviewable => ({
      kind: "note",
      key: noteKey(i.id),
      title: i.text.slice(0, 70),
      source: i.text,
      sr: srOf(i),
      item: i,
    })),
  ...items
    .filter((i) => i.status === "decision" && i.decision && !i.decision.outcome)
    .map((i): Reviewable => ({
      kind: "decision",
      key: decisionKey(i.id),
      title: "⚖ " + i.text.slice(0, 60),
      source: i.text + "\n\nYou expected: " + i.decision!.expect,
      sr: { idx: 0, due: i.decision!.resolveAt },
      item: i,
    })),
  ...items.flatMap((i) =>
    (i.cards || []).map((c): Reviewable => ({
      kind: "card",
      key: cardKey(c.id),
      title: c.q.slice(0, 70),
      source: c.a,
      sr: c.sr || { idx: -1, due: 0 },
      item: i,
      card: c,
    })),
  ),
  ...books.flatMap((b) =>
    b.chapters.map((ch): Reviewable => ({
      kind: "book",
      key: chapterKey(ch.id),
      title: `${b.title} — ${ch.label}`,
      source: ch.recap,
      sr: srOf(ch),
      book: b,
      ch,
    })),
  ),
];

export const reviewRecordsOf = (r: Reviewable): ReviewRecord[] => {
  switch (r.kind) {
    case "card":
      return r.card.reviews || [];
    case "note":
      return r.item.reviews || [];
    case "book":
      return r.ch.reviews || [];
    default:
      return [];
  }
};

export const gapsOf = (r: Reviewable): Gap[] => {
  switch (r.kind) {
    case "note":
      return r.item.gaps || [];
    case "book":
      return r.ch.gaps || [];
    default:
      return [];
  }
};

export const openGapCount = (r: Reviewable): number => gapsOf(r).filter((g) => !g.done).length;

const failWeight = (grade: Grade) => (grade === "again" ? 1 : grade === "hard" ? 0.5 : 0);

/**
 * Weakness score for drill and queue ordering. Heaviest first:
 * recent again/hard grades (4 per point over the last 3 reviews) >
 * distance from the top of the ladder (up to 3) >
 * open gaps (up to 2) >
 * recorded hint usage (up to 1).
 * A base of 1 keeps every item samplable.
 */
export const weaknessScore = (r: Reviewable): number => {
  const recent = reviewRecordsOf(r).slice(-3);
  const fails = recent.reduce((s, rec) => s + failWeight(rec.grade), 0);
  const levelDeficit = (TOP - Math.max(0, r.sr.idx)) / TOP;
  const gaps = openGapCount(r);
  const hints = recent.reduce((s, rec) => s + (rec.hints || 0), 0);
  return (
    1 + 4 * fails + 3 * levelDeficit + 2 * (Math.min(gaps, 3) / 3) + 1 * (Math.min(hints, 3) / 3)
  );
};

export interface GradeResult {
  idx: number;
  days: number;
}

/** Where a grade sends an item on the ladder, and how many days until it is due again. */
export const gradeDays = (r: { sr: SR }, grade: Grade): GradeResult => {
  const cur = Math.max(0, r.sr.idx);
  switch (grade) {
    case "again":
      return { idx: 0, days: 1 };
    case "hard":
      return { idx: cur, days: Math.max(1, Math.round(INTERVALS[cur] / 2)) };
    case "good": {
      const idx = Math.min(r.sr.idx + 1, TOP);
      return { idx, days: INTERVALS[idx] };
    }
    case "easy": {
      const idx = Math.min(r.sr.idx + 2, TOP);
      return { idx, days: INTERVALS[idx] };
    }
  }
};

export type MasteryBand = "new" | "learning" | "solid" | "mastered";

export const masteryBand = (idx: number): MasteryBand =>
  idx < 0 ? "new" : idx <= 2 ? "learning" : idx <= 4 ? "solid" : "mastered";
