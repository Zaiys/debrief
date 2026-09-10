import { chapterKey, chatKey, decisionKey, noteKey } from "@/lib/keys";
import type { Book, Entry, Item, Session } from "@/types";

const verdictLabel = (v: string | undefined) =>
  v === "called" ? "called it" : v === "partly" ? "partly right" : "missed it";

/** Everything the Library can show, in a uniform shape. */
export const buildEntries = (items: Item[], books: Book[], sessions: Session[]): Entry[] => [
  ...items
    .filter((i) => i.status === "decision" && i.decision)
    .map((i): Entry => {
      const d = i.decision!;
      return {
        kind: "decision",
        key: decisionKey(i.id),
        title: "⚖ " + i.text.slice(0, 70) + (i.text.length > 70 ? "…" : ""),
        body:
          i.text +
          "\n\nExpected: " +
          d.expect +
          (d.outcome
            ? "\n\nWhat happened: " + d.outcome + "\n\nVerdict: " + verdictLabel(d.verdict)
            : "\n\n(unresolved — due " + new Date(d.resolveAt).toLocaleDateString() + ")"),
        item: i,
      };
    }),
  ...items
    .filter((i) => i.status !== "decision")
    .map((i): Entry => ({
      kind: "note",
      key: noteKey(i.id),
      title: i.text.slice(0, 80) + (i.text.length > 80 ? "…" : ""),
      body: i.text + (i.rebuild ? "\n\nYour rebuild:\n" + i.rebuild : ""),
      item: i,
    })),
  ...books.flatMap((b) =>
    b.chapters.map((ch): Entry => ({
      kind: "book",
      key: chapterKey(ch.id),
      title: `${b.title} — ${ch.label}`,
      body: ch.recap,
      book: b,
      ch,
    })),
  ),
  ...sessions
    .filter((s) => !s.sourceKey && !(s.topics && s.topics.length))
    .map((s): Entry => ({
      kind: "chat",
      key: chatKey(s.id),
      title: s.title,
      body: s.msgs
        .filter((m) => !m.hidden)
        .map((m) => (m.role === "user" ? "You: " : "Officer: ") + m.content)
        .join("\n\n"),
      session: s,
    })),
];

const bigWords = (t: string) => new Set(t.toLowerCase().match(/[a-z]{5,}/g) || []);

/** Entries sharing at least two substantial words with `entry` — candidate links, never auto-applied. */
export const suggestedLinksFor = (
  entry: Entry,
  all: Entry[],
  isLinked: (a: string, b: string) => boolean,
): Entry[] =>
  all
    .filter((e) => {
      if (e.key === entry.key || isLinked(entry.key, e.key)) return false;
      const a = bigWords(entry.body);
      const b = bigWords(e.body);
      let shared = 0;
      for (const w of a) if (b.has(w) && ++shared >= 2) return true;
      return false;
    })
    .slice(0, 4);

const searchableTitle = (e: Entry) =>
  (e.title + " " + (e.kind === "note" ? e.item.topic || "" : "")).toLowerCase();

/** 4 title match · 3 every word prefixes a title word · 2 body match · 1 subsequence of the title. */
export const fuzzyScore = (query: string, e: Entry): number => {
  const t = searchableTitle(e);
  const b = e.body.toLowerCase();
  if (t.includes(query)) return 4;
  const words = query.split(/\s+/).filter(Boolean);
  if (words.length && words.every((w) => t.split(/[^a-z0-9]+/).some((tw) => tw.startsWith(w)))) {
    return 3;
  }
  if (b.includes(query)) return 2;
  if (query.length >= 3) {
    let i = 0;
    for (const ch of t) {
      if (ch === query[i]) i++;
      if (i === query.length) break;
    }
    if (i === query.length) return 1;
  }
  return 0;
};

export const filterEntries = (all: Entry[], query: string): Entry[] => {
  const q = query.trim().toLowerCase();
  if (!q) return all;
  return all.filter((e) => (searchableTitle(e) + " " + e.body.toLowerCase()).includes(q));
};

export const suggestEntries = (all: Entry[], query: string): Entry[] => {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  return all
    .map((e) => [fuzzyScore(q, e), e] as const)
    .filter((x) => x[0] > 0)
    .sort((a, b) => b[0] - a[0])
    .slice(0, 6)
    .map((x) => x[1]);
};

export type MapNode = Entry & { x: number; y: number };

/** Entries laid out on a ring for the idea map. */
export const layoutMap = (all: Entry[]): MapNode[] =>
  all.map((e, i) => {
    const ang = (i / Math.max(all.length, 1)) * Math.PI * 2 - Math.PI / 2;
    return { ...e, x: 320 + 215 * Math.cos(ang), y: 245 + 180 * Math.sin(ang) };
  });

/** Group label for the archive list; ranked so topics come first and chats last. */
export const groupOf = (e: Entry): string =>
  e.kind === "decision"
    ? "decisions ⚖"
    : e.kind === "note"
      ? (e.item.topic || "").trim() || "unsorted notes"
      : e.kind === "book"
        ? "book · " + e.book.title
        : "chats";

export const groupRank = (name: string): number =>
  name === "chats"
    ? 4
    : name.startsWith("book · ")
      ? 3
      : name === "unsorted notes"
        ? 2
        : name === "decisions ⚖"
          ? 1
          : 0;
