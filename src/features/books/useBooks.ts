import { useCallback, useMemo, useState } from "react";

import { callClaude, parseJsonArray } from "@/api/client";
import { BOOK_LOOKUP_SYSTEM, MODELS, WEB_SEARCH_TOOL } from "@/api/prompts";
import { chapterKey } from "@/lib/keys";
import { useSpeech } from "@/speech";
import type { CheckpointMode, DebriefStore } from "@/store/useDebriefStore";
import type { Book, BookLookupResult, Chapter } from "@/types";

import type { Coach } from "../coach/useCoach";
import { chapterSeed } from "../coach/seeds";
import { firstReviewSR } from "../notes/items";

interface Args {
  store: DebriefStore;
  coach: Pick<Coach, "beginSession" | "memoryFor">;
  checkpointMode: CheckpointMode;
}

export type Books = ReturnType<typeof useBooks>;

const UNCATEGORISED = "Uncategorised";

export const genreOf = (b: Book): string => {
  const g = b.meta?.categories ? b.meta.categories.split(/[,/|]/)[0].trim() : "";
  return g || UNCATEGORISED;
};

export const pctOf = (b: Book): number => {
  const total = b.meta?.pages;
  if (!total || !b.progress) return 0;
  return Math.min(100, Math.round((b.progress / total) * 100));
};

/** The shelf: books, chapter recaps written from memory, reading progress, and chapter debriefs. */
export function useBooks({ store, coach, checkpointMode }: Args) {
  const { books, sessions, links, persistBooks, persistSessions, persistLinks, setSaveNote } =
    store;

  const [activeBookId, setActiveBookId] = useState<number | null>(null);
  const activeBook = books.find((b) => b.id === activeBookId) || null;

  // --- adding a book --------------------------------------------------------------
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [results, setResults] = useState<BookLookupResult[]>([]);
  const [lookingUp, setLookingUp] = useState(false);

  const lookup = useCallback(async () => {
    const t = title.trim();
    if (!t || lookingUp) return;
    setLookingUp(true);
    setResults([]);
    setSaveNote("");
    try {
      const text = await callClaude({
        model: MODELS.capable,
        max_tokens: 1200,
        system: BOOK_LOOKUP_SYSTEM,
        messages: [
          { role: "user", content: `Book: ${t}${author.trim() ? " by " + author.trim() : ""}` },
        ],
        tools: [WEB_SEARCH_TOOL],
      });
      const arr = parseJsonArray(text);
      if (!arr) throw new Error("no json");
      const out = (arr as Array<Record<string, unknown>>)
        .slice(0, 3)
        .map((r): BookLookupResult => ({
          title: String(r.title || "").slice(0, 120),
          author: String(r.author || "").slice(0, 80),
          year: String(r.year || "").slice(0, 4),
          publisher: String(r.publisher || "").slice(0, 60),
          pages: Number(r.pages) || null,
          description: String(r.description || "").slice(0, 700),
          categories: String(r.genre || "").slice(0, 40),
        }))
        .filter((r) => r.title);
      setResults(out);
      if (!out.length) setSaveNote("No matches found — you can still add it manually.");
    } catch {
      setSaveNote("Book search failed — you can still add it manually.");
    }
    setLookingUp(false);
  }, [title, author, lookingUp, setSaveNote]);

  const addFromResult = useCallback(
    (r: BookLookupResult) => {
      const nb: Book = {
        id: Date.now(),
        title: r.title,
        author: r.author,
        meta: {
          year: r.year,
          publisher: r.publisher,
          pages: r.pages,
          description: r.description,
          categories: r.categories,
        },
        chapters: [],
      };
      persistBooks([nb, ...books]);
      setTitle("");
      setAuthor("");
      setResults([]);
      setActiveBookId(nb.id);
    },
    [books, persistBooks],
  );

  const addManually = useCallback(() => {
    const t = title.trim();
    if (!t) return;
    const nb: Book = { id: Date.now(), title: t, author: author.trim(), chapters: [] };
    persistBooks([nb, ...books]);
    setTitle("");
    setAuthor("");
    setActiveBookId(nb.id);
  }, [title, author, books, persistBooks]);

  const remove = useCallback(
    (b: Book) => {
      const chKeys = b.chapters.map((c) => chapterKey(c.id));
      persistSessions(sessions.filter((s) => !s.sourceKey || !chKeys.includes(s.sourceKey)));
      persistLinks(links.filter((l) => !chKeys.includes(l.a) && !chKeys.includes(l.b)));
      persistBooks(books.filter((x) => x.id !== b.id));
      if (activeBookId === b.id) setActiveBookId(null);
    },
    [books, sessions, links, activeBookId, persistBooks, persistSessions, persistLinks],
  );

  const shelfGenres = useMemo(
    () =>
      [...new Set(books.map(genreOf))].sort(
        (a, b) => Number(a === UNCATEGORISED) - Number(b === UNCATEGORISED) || a.localeCompare(b),
      ),
    [books],
  );

  // --- reading progress -------------------------------------------------------------
  const setProgress = useCallback(
    (b: Book, page: string | number) => {
      const total = b.meta?.pages || 0;
      const p = Math.max(0, Math.min(Number(page) || 0, total || 99_999));
      persistBooks(books.map((x) => (x.id === b.id ? { ...x, progress: p } : x)));
    },
    [books, persistBooks],
  );
  const setTotalPages = useCallback(
    (b: Book, pages: string | number) => {
      const p = Math.max(0, Number(pages) || 0);
      persistBooks(
        books.map((x) =>
          x.id === b.id ? { ...x, meta: { ...(x.meta || {}), pages: p || null } } : x,
        ),
      );
    },
    [books, persistBooks],
  );

  // --- chapter recaps -----------------------------------------------------------------
  const [chapterLabel, setChapterLabel] = useState("");
  const [chapterDraft, setChapterDraft] = useState("");
  const speech = useSpeech((t) => setChapterDraft((p) => (p ? p + " " : "") + t.trim()));

  const recapBlocked = checkpointMode === "required" && !!activeBook?.checkpointPending;

  /** A recap counts as a rebuild: it starts on the review ladder immediately and offers a checkpoint. */
  const addChapter = useCallback(() => {
    const recap = chapterDraft.trim();
    if (!recap || !activeBook || recapBlocked) return;
    const ch: Chapter = {
      id: Date.now(),
      label: chapterLabel.trim() || `Chapter ${activeBook.chapters.length + 1}`,
      recap,
      ts: new Date().toISOString(),
      sr: firstReviewSR(),
    };
    persistBooks(
      books.map((b) =>
        b.id === activeBookId
          ? { ...b, chapters: [...b.chapters, ch], checkpointPending: chapterKey(ch.id) }
          : b,
      ),
    );
    setChapterLabel("");
    setChapterDraft("");
  }, [chapterDraft, chapterLabel, activeBook, activeBookId, recapBlocked, books, persistBooks]);

  const removeChapter = useCallback(
    (b: Book, ch: Chapter) =>
      persistBooks(
        books.map((x) =>
          x.id === b.id ? { ...x, chapters: x.chapters.filter((c) => c.id !== ch.id) } : x,
        ),
      ),
    [books, persistBooks],
  );

  const debriefChapter = useCallback(
    (book: Book, ch: Chapter) => {
      const key = chapterKey(ch.id);
      void coach.beginSession(
        { source: key, mode: "debrief" },
        chapterSeed(book, ch, coach.memoryFor(key)),
      );
    },
    [coach],
  );

  const finishedCount = books.filter((b) => pctOf(b) >= 100).length;
  const pagesRead = books.reduce((s, b) => s + (b.progress || 0), 0);

  return {
    activeBookId,
    setActiveBookId,
    activeBook,
    title,
    setTitle,
    author,
    setAuthor,
    results,
    lookingUp,
    lookup,
    addFromResult,
    addManually,
    remove,
    shelfGenres,
    setProgress,
    setTotalPages,
    chapterLabel,
    setChapterLabel,
    chapterDraft,
    setChapterDraft,
    speech,
    recapBlocked,
    addChapter,
    removeChapter,
    debriefChapter,
    finishedCount,
    pagesRead,
  };
}
