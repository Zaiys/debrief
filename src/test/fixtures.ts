import type { Book, Chapter, Item, ReviewRecord, Reviewable, SR } from "@/types";

let seq = 1;

export const sr = (idx: number, due = 0): SR => ({ idx, due });

export const item = (over: Partial<Item> = {}): Item => ({
  id: over.id ?? seq++,
  text: "note",
  status: "rebuilt",
  rebuild: "in my own words",
  ts: "2026-01-01T00:00:00.000Z",
  ...over,
});

export const rawItem = (over: Partial<Item> = {}): Item =>
  item({ status: "raw", rebuild: "", ...over });

export const chapter = (over: Partial<Chapter> = {}): Chapter => ({
  id: over.id ?? seq++,
  label: "Chapter 1",
  recap: "recap",
  ts: "2026-01-01T00:00:00.000Z",
  ...over,
});

export const book = (over: Partial<Book> = {}): Book => ({
  id: over.id ?? seq++,
  title: "Book",
  author: "Author",
  chapters: [],
  ...over,
});

export const review = (over: Partial<ReviewRecord> = {}): ReviewRecord => ({
  text: "",
  ok: true,
  grade: "good",
  pred: null,
  hints: 0,
  ts: "2026-01-01T00:00:00.000Z",
  ...over,
});

/** A note reviewable with controllable ladder position and history. */
export const noteReviewable = (
  srIdx = 3,
  itemOver: Partial<Item> = {},
): Extract<Reviewable, { kind: "note" }> => {
  const i = item({ reviews: [], gaps: [], ...itemOver });
  return { kind: "note", key: `n${i.id}`, title: i.text, source: i.text, sr: sr(srIdx), item: i };
};
