import { useCallback, useMemo, useState } from "react";

import type { DebriefStore } from "@/store/useDebriefStore";
import type { Entry, Gap, Item, Link, ReviewRecord, Session } from "@/types";

import {
  buildEntries,
  filterEntries,
  layoutMap,
  suggestEntries,
  suggestedLinksFor,
} from "./entries";

interface Args {
  store: DebriefStore;
  /** Called when a chat entry is deleted so the live session can be reset if it was that chat. */
  onSessionDeleted: (sessionId: number) => void;
}

export type Archive = ReturnType<typeof useArchive>;

/** The Library's view over notes, chapters and chats, plus links between them. */
export function useArchive({ store, onSessionDeleted }: Args) {
  const { items, books, sessions, links, persist, persistBooks, persistSessions, persistLinks } =
    store;

  const allEntries = useMemo(() => buildEntries(items, books, sessions), [items, books, sessions]);
  const entryByKey = useCallback(
    (key: string) => allEntries.find((e) => e.key === key),
    [allEntries],
  );

  // --- search ---------------------------------------------------------------
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => filterEntries(allEntries, query), [allEntries, query]);
  const suggestions = useMemo(() => suggestEntries(allEntries, query), [allEntries, query]);

  // --- links ----------------------------------------------------------------
  const linkedKeysOf = useCallback(
    (key: string) =>
      links.filter((l) => l.a === key || l.b === key).map((l) => (l.a === key ? l.b : l.a)),
    [links],
  );
  const isLinked = useCallback(
    (a: string, b: string) =>
      links.some((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a)),
    [links],
  );
  const addLink = useCallback(
    (a: string, b: string, note?: string) => {
      if (!a || !b || a === b || isLinked(a, b)) return;
      const link: Link = note ? { a, b, note } : { a, b };
      persistLinks([...links, link]);
    },
    [links, isLinked, persistLinks],
  );
  const removeLink = useCallback(
    (a: string, b: string) =>
      persistLinks(links.filter((l) => !((l.a === a && l.b === b) || (l.a === b && l.b === a)))),
    [links, persistLinks],
  );
  const linkNoteOf = useCallback(
    (a: string, b: string) => {
      const l = links.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));
      return l?.note || "";
    },
    [links],
  );
  const suggestedFor = useCallback(
    (entry: Entry) => suggestedLinksFor(entry, allEntries, isLinked),
    [allEntries, isLinked],
  );

  // --- idea map & connection workout -------------------------------------------
  const mapNodes = useMemo(() => layoutMap(allEntries), [allEntries]);
  const nodeByKey = useCallback((k: string) => mapNodes.find((n) => n.key === k), [mapNodes]);

  const [connPair, setConnPair] = useState<[string, string] | null>(null);
  const [connText, setConnText] = useState("");
  const newConnPair = useCallback(() => {
    const pool = allEntries.filter((x) => x.kind !== "chat");
    if (pool.length < 2) {
      setConnPair(null);
      return;
    }
    const pick = () => pool[Math.floor(Math.random() * pool.length)];
    let a = pick();
    let b = pick();
    for (let tries = 1; (a.key === b.key || isLinked(a.key, b.key)) && tries < 40; tries++) {
      a = pick();
      b = pick();
    }
    if (a.key === b.key || isLinked(a.key, b.key)) {
      setConnPair(null);
      return;
    }
    setConnPair([a.key, b.key]);
    setConnText("");
  }, [allEntries, isLinked]);
  const saveConn = useCallback(() => {
    if (!connPair || !connText.trim()) return;
    addLink(connPair[0], connPair[1], connText.trim().slice(0, 140));
    newConnPair();
  }, [connPair, connText, addLink, newConnPair]);
  const closeConn = useCallback(() => setConnPair(null), []);

  // --- history & gaps (read side) ---------------------------------------------
  const historyOf = useCallback(
    (e: Entry): { chats: Session[]; blurts: ReviewRecord[] } => ({
      chats: sessions.filter(
        (s) => s.sourceKey === e.key || (s.topics && s.topics.includes(e.key)),
      ),
      blurts: (e.kind === "note" ? e.item.reviews : e.kind === "book" ? e.ch.reviews : null) || [],
    }),
    [sessions],
  );
  const gapsOf = useCallback(
    (e: Entry): Gap[] =>
      (e.kind === "note" ? e.item.gaps : e.kind === "book" ? e.ch.gaps : null) || [],
    [],
  );

  // --- note metadata ----------------------------------------------------------
  const noteTopics = useMemo(
    () => [...new Set(items.map((i) => (i.topic || "").trim()).filter(Boolean))].sort(),
    [items],
  );
  const setNoteTopic = useCallback(
    (item: Item, v: string) =>
      persist(items.map((i) => (i.id === item.id ? { ...i, topic: v.slice(0, 40) } : i))),
    [items, persist],
  );
  const setNoteExam = useCallback(
    (item: Item, examId: number | null) =>
      persist(items.map((i) => (i.id === item.id ? { ...i, examId: examId || null } : i))),
    [items, persist],
  );

  // --- delete -----------------------------------------------------------------
  const deleteEntry = useCallback(
    (e: Entry) => {
      if (e.kind === "note" || e.kind === "decision") {
        persist(items.filter((i) => i.id !== e.item.id));
      } else if (e.kind === "book") {
        persistBooks(
          books.map((b) =>
            b.id === e.book.id ? { ...b, chapters: b.chapters.filter((c) => c.id !== e.ch.id) } : b,
          ),
        );
      } else {
        persistSessions(sessions.filter((s) => s.id !== e.session.id));
        onSessionDeleted(e.session.id);
      }
      persistLinks(links.filter((l) => l.a !== e.key && l.b !== e.key));
    },
    [
      items,
      books,
      sessions,
      links,
      persist,
      persistBooks,
      persistSessions,
      persistLinks,
      onSessionDeleted,
    ],
  );

  const deleteSession = useCallback(
    (id: number) => {
      persistSessions(sessions.filter((x) => x.id !== id));
      onSessionDeleted(id);
    },
    [sessions, persistSessions, onSessionDeleted],
  );

  return {
    allEntries,
    entryByKey,
    query,
    setQuery,
    filtered,
    suggestions,
    linkedKeysOf,
    isLinked,
    addLink,
    removeLink,
    linkNoteOf,
    suggestedFor,
    mapNodes,
    nodeByKey,
    connPair,
    connText,
    setConnText,
    newConnPair,
    saveConn,
    closeConn,
    historyOf,
    gapsOf,
    noteTopics,
    setNoteTopic,
    setNoteExam,
    deleteEntry,
    deleteSession,
  };
}
