import { useCallback, useState } from "react";

import { useSpeech } from "@/speech";
import type { Item } from "@/types";

import { firstReviewSR } from "../notes/items";

interface Args {
  items: Item[];
  persist: (next: Item[]) => void;
  /** Bring the rebuild view on screen. */
  show: () => void;
}

export type Rebuild = ReturnType<typeof useRebuild>;

/**
 * Rebuilding: writing a captured idea again from memory. This is the step that
 * turns a raw note into something reviewable.
 */
export function useRebuild({ items, persist, show }: Args) {
  const [activeId, setActiveId] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [revealed, setRevealed] = useState(false);
  const speech = useSpeech((t) => setDraft((p) => (p ? p + " " : "") + t.trim()));

  const active = items.find((i) => i.id === activeId) || null;

  const open = useCallback(
    (id: number) => {
      setActiveId(id);
      setDraft("");
      setRevealed(false);
      show();
    },
    [show],
  );

  const cancel = useCallback(() => {
    setActiveId(null);
    setDraft("");
    setRevealed(false);
  }, []);

  /** Save the rebuild and give the note its first review clock (kept if it already has one). */
  const finish = useCallback(() => {
    persist(
      items.map((i) =>
        i.id === activeId
          ? { ...i, status: "rebuilt", rebuild: draft.trim(), sr: i.sr || firstReviewSR() }
          : i,
      ),
    );
    cancel();
  }, [items, activeId, draft, persist, cancel]);

  return { activeId, active, draft, setDraft, revealed, setRevealed, speech, open, cancel, finish };
}
