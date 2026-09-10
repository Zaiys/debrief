import type { Item, SR, Source } from "@/types";

/** A fresh capture. Raw notes never enter the review queue until rebuilt. */
export const newRawItem = (text: string, extra: Partial<Item> = {}): Item => ({
  id: Date.now(),
  text,
  status: "raw",
  rebuild: "",
  ts: new Date().toISOString(),
  ...extra,
});

/** The clock every rebuilt note, new card and chapter recap starts on: due tomorrow, level 0. */
export const firstReviewSR = (now = Date.now()): SR => ({ idx: 0, due: now + 86_400_000 });

export const newDecision = (text: string, expect: string, days: number): Item => ({
  id: Date.now(),
  text,
  status: "decision",
  rebuild: "",
  decision: { expect, resolveAt: Date.now() + days * 86_400_000 },
  ts: new Date().toISOString(),
});

export const attachSource = (item: Item, source: Source): Item => ({
  ...item,
  sources: [...(item.sources || []), source],
  checkpointPending: true,
});

export const researchLinksFor = (query: string): Array<[label: string, url: string]> => [
  ["scholar", "https://scholar.google.com/scholar?q=" + encodeURIComponent(query)],
  [
    "ted-ed",
    "https://www.youtube.com/results?search_query=" + encodeURIComponent("TED-Ed " + query),
  ],
  ["web", "https://www.google.com/search?q=" + encodeURIComponent(query)],
];
