import { useCallback, useState } from "react";

import { callClaude } from "@/api/client";
import { CARD_CHECK_SYSTEM, MODELS } from "@/api/prompts";
import type { DebriefStore } from "@/store/useDebriefStore";
import type { Card, ChatMessage, Item, Session } from "@/types";

import { attachSource, firstReviewSR } from "../notes/items";

interface Args {
  store: DebriefStore;
}

export type SourcesAndCards = ReturnType<typeof useSourcesAndCards>;

export interface HarvestRow {
  q: string;
  keep: boolean;
  a: string;
  check: string;
}

const CHECK_FAILED = "Couldn't review it — try again.";

/**
 * Candidate card questions are the officer's actual interrogative turns,
 * parsed locally from the transcript — no model call. Answers start empty and
 * must be written by the student, from memory.
 */
export const extractOfficerQuestions = (msgs: ChatMessage[]): string[] => {
  const qs: string[] = [];
  msgs
    .filter((m) => m.role === "assistant")
    .forEach((m) => {
      (m.content.match(/[^.!?]+\?/g) || []).forEach((s) => {
        const q = s
          .trim()
          .replace(/^["'“”)\]]+/, "")
          .trim();
        if (q.length >= 8 && q.length <= 200 && !qs.includes(q)) qs.push(q);
      });
    });
  return qs.slice(0, 30);
};

/** Sources attached to notes, self-written flashcards, and harvesting cards from past sessions. */
export function useSourcesAndCards({ store }: Args) {
  const { items, persist, setSaveNote } = store;

  // --- sources -------------------------------------------------------------------
  const addSource = useCallback(
    (item: Item, name: string, text: string) => {
      const src = {
        name: (name || "pasted notes").slice(0, 60),
        text: String(text || "").slice(0, 20_000),
      };
      if (!src.text.trim()) return false;
      persist(items.map((i) => (i.id === item.id ? attachSource(i, src) : i)));
      return true;
    },
    [items, persist],
  );
  const removeSource = useCallback(
    (item: Item, index: number) =>
      persist(
        items.map((i) =>
          i.id === item.id ? { ...i, sources: (i.sources || []).filter((_, x) => x !== index) } : i,
        ),
      ),
    [items, persist],
  );
  const readSourceFile = useCallback(
    (item: Item, file: File | null | undefined) => {
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => addSource(item, file.name, String(reader.result || ""));
      reader.readAsText(file);
    },
    [addSource],
  );

  // --- cards ----------------------------------------------------------------------
  const newCard = (q: string, a: string, id = Date.now()): Card => ({
    id,
    q: q.slice(0, 200),
    a: a.slice(0, 500),
    sr: firstReviewSR(),
  });

  const addCard = useCallback(
    (item: Item, q: string, a: string) => {
      const qq = q.trim();
      const aa = a.trim();
      if (!qq || !aa) return false;
      persist(
        items.map((i) =>
          i.id === item.id ? { ...i, cards: [...(i.cards || []), newCard(qq, aa)] } : i,
        ),
      );
      return true;
    },
    [items, persist],
  );
  const removeCard = useCallback(
    (item: Item, cardId: number) =>
      persist(
        items.map((i) =>
          i.id === item.id ? { ...i, cards: (i.cards || []).filter((c) => c.id !== cardId) } : i,
        ),
      ),
    [items, persist],
  );

  /** The checker flags weaknesses in a card; it never rewrites it. */
  const reviewCard = useCallback(async (q: string, a: string): Promise<string> => {
    try {
      const out = await callClaude({
        model: MODELS.fast,
        max_tokens: 300,
        system: CARD_CHECK_SYSTEM,
        messages: [{ role: "user", content: `Q: ${q.slice(0, 250)}\nA: ${a.slice(0, 400)}` }],
      });
      return out.slice(0, 500) || CHECK_FAILED;
    } catch {
      return CHECK_FAILED;
    }
  }, []);

  // --- harvest --------------------------------------------------------------------
  const [harvestFor, setHarvestFor] = useState<number | null>(null);
  const [harvestRows, setHarvestRows] = useState<HarvestRow[]>([]);
  const [harvestTarget, setHarvestTarget] = useState("");
  const [harvestChecking, setHarvestChecking] = useState<number | null>(null);

  const openHarvest = useCallback((sess: Session) => {
    setHarvestRows(
      extractOfficerQuestions(sess.msgs).map((q) => ({ q, keep: false, a: "", check: "" })),
    );
    const src = sess.sourceKey || "";
    setHarvestTarget(src.startsWith("n") ? src.slice(1) : "");
    setHarvestFor(sess.id);
  }, []);
  const closeHarvest = useCallback(() => {
    setHarvestFor(null);
    setHarvestRows([]);
    setHarvestTarget("");
  }, []);
  const toggleHarvest = useCallback(
    (sess: Session) => (harvestFor === sess.id ? closeHarvest() : openHarvest(sess)),
    [harvestFor, closeHarvest, openHarvest],
  );
  const updateHarvestRow = useCallback(
    (i: number, patch: Partial<HarvestRow>) =>
      setHarvestRows((rows) => rows.map((r, x) => (x === i ? { ...r, ...patch } : r))),
    [],
  );
  const checkHarvestRow = useCallback(
    async (i: number) => {
      const r = harvestRows[i];
      if (!r || !r.q.trim() || !r.a.trim() || harvestChecking !== null) return;
      setHarvestChecking(i);
      const fb = await reviewCard(r.q.trim(), r.a.trim());
      updateHarvestRow(i, { check: fb });
      setHarvestChecking(null);
    },
    [harvestRows, harvestChecking, reviewCard, updateHarvestRow],
  );
  const saveHarvest = useCallback(() => {
    const targetId = Number(harvestTarget);
    const target = items.find((i) => i.id === targetId);
    if (!target) return;
    const picked = harvestRows.filter((r) => r.keep && r.q.trim() && r.a.trim());
    if (!picked.length) return;
    const now = Date.now();
    const cards = picked.map((r, i) => newCard(r.q.trim(), r.a.trim(), now + i));
    persist(
      items.map((it) =>
        it.id === targetId ? { ...it, cards: [...(it.cards || []), ...cards] } : it,
      ),
    );
    setSaveNote(
      `✓ ${cards.length} card${cards.length > 1 ? "s" : ""} harvested — first review tomorrow`,
    );
    closeHarvest();
  }, [harvestTarget, harvestRows, items, persist, setSaveNote, closeHarvest]);

  return {
    addSource,
    removeSource,
    readSourceFile,
    addCard,
    removeCard,
    reviewCard,
    harvestFor,
    harvestRows,
    harvestTarget,
    setHarvestTarget,
    harvestChecking,
    openHarvest,
    closeHarvest,
    toggleHarvest,
    updateHarvestRow,
    checkHarvestRow,
    saveHarvest,
  };
}
