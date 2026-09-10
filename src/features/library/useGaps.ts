import { useCallback, useState } from "react";

import { callClaude, parseJsonArray } from "@/api/client";
import { MODELS, RESOURCE_FINDER_SYSTEM, WEB_SEARCH_TOOL } from "@/api/prompts";
import type { DebriefStore } from "@/store/useDebriefStore";
import type { Entry, Gap, Resource } from "@/types";

interface Args {
  store: DebriefStore;
  gapsOf: (e: Entry) => Gap[];
}

export type Gaps = ReturnType<typeof useGaps>;

/** Gaps pinned to a note or chapter by the officer's verdicts, and the human resources to close them. */
export function useGaps({ store, gapsOf }: Args) {
  const { items, books, persist, persistBooks } = store;

  const update = useCallback(
    (e: Entry, fn: (gaps: Gap[]) => Gap[]) => {
      if (e.kind === "note") {
        persist(items.map((i) => (i.id === e.item.id ? { ...i, gaps: fn(i.gaps || []) } : i)));
      } else if (e.kind === "book") {
        persistBooks(
          books.map((b) =>
            b.id === e.book.id
              ? {
                  ...b,
                  chapters: b.chapters.map((c) =>
                    c.id === e.ch.id ? { ...c, gaps: fn(c.gaps || []) } : c,
                  ),
                }
              : b,
          ),
        );
      }
    },
    [items, books, persist, persistBooks],
  );

  const toggle = useCallback(
    (e: Entry, index: number) =>
      update(e, (gs) => gs.map((g, i) => (i === index ? { ...g, done: !g.done } : g))),
    [update],
  );
  const remove = useCallback(
    (e: Entry, index: number) => update(e, (gs) => gs.filter((_, i) => i !== index)),
    [update],
  );

  // --- resources ------------------------------------------------------------------
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [note, setNote] = useState("");

  /** Find human-made learning resources for a gap. The model searches; it never teaches. */
  const findResources = useCallback(
    async (e: Entry, index: number) => {
      const g = gapsOf(e)[index];
      if (!g || busyKey) return;
      const key = e.key + index;
      setBusyKey(key);
      setNote("");
      try {
        const text = await callClaude({
          model: MODELS.capable,
          max_tokens: 1500,
          system: RESOURCE_FINDER_SYSTEM,
          messages: [
            {
              role: "user",
              content: `Topic to learn: ${g.text}. Broader context: ${e.title.slice(0, 120)}`,
            },
          ],
          tools: [WEB_SEARCH_TOOL],
        });
        const arr = parseJsonArray(text);
        if (!arr) throw new Error("no json");
        const resources: Resource[] = (arr as Array<Record<string, unknown>>)
          .slice(0, 5)
          .map((r) => ({
            title: String(r.title || "").slice(0, 110),
            url: String(r.url || ""),
            kind: r.kind === "video" ? ("video" as const) : ("article" as const),
          }))
          .filter((r) => /^https?:\/\//.test(r.url) && r.title);
        if (!resources.length) throw new Error("empty");
        update(e, (gs) => gs.map((x, i) => (i === index ? { ...x, resources } : x)));
      } catch {
        setNote("Couldn't fetch resources — use the YouTube/web buttons instead");
      }
      setBusyKey(null);
    },
    [gapsOf, busyKey, update],
  );

  return { toggle, remove, findResources, busyKey, note };
}
