import { useCallback, useState } from "react";

import { callClaude } from "@/api/client";
import { ASK_MATERIAL_SYSTEM, HINT_SYSTEM, MODELS } from "@/api/prompts";
import { noteKey } from "@/lib/keys";
import type { Entry, Item } from "@/types";

interface Args {
  items: Item[];
  entryByKey: (key: string) => Entry | undefined;
  linkedKeysOf: (key: string) => string[];
}

export interface HintResult {
  ok: boolean;
  text: string;
}

export type MaterialHints = ReturnType<typeof useMaterialHints>;

const NO_MATERIAL = "No material to draw from — attach sources or link notes first.";
const FETCH_FAILED = "Couldn't fetch a hint — try again.";

/**
 * Hints and lookups over the student's own material.
 *
 * The model may only quote the provided material verbatim and add one nudging
 * question — never an answer, never outside knowledge.
 */
export function useMaterialHints({ items, entryByKey, linkedKeysOf }: Args) {
  /** Notes, rebuilds and attached sources for a set of keys plus their linked neighbours. */
  const materialFor = useCallback(
    (keys: string[]): string => {
      const parts: string[] = [];
      const seen = new Set<string>();
      const add = (key: string, label: string) => {
        if (!key || seen.has(key)) return;
        seen.add(key);
        const e = entryByKey(key);
        if (!e) return;
        parts.push(`[${label}: ${e.title.slice(0, 60)}]\n${e.body.slice(0, 1500)}`);
        if (e.kind === "note") {
          (e.item.sources || []).forEach((s) =>
            parts.push(`[attached source: ${s.name}]\n${s.text.slice(0, 1500)}`),
          );
        }
      };
      keys.forEach((k) => {
        add(k, "your note");
        linkedKeysOf(k).forEach((lk) => add(lk, "linked note"));
      });
      return parts.join("\n\n").slice(0, 7000);
    },
    [entryByKey, linkedKeysOf],
  );

  const fetchHint = useCallback(
    async (question: string, keys: string[], system = HINT_SYSTEM): Promise<HintResult> => {
      const material = materialFor(keys);
      if (!material.trim()) return { ok: false, text: NO_MATERIAL };
      try {
        const out = (
          await callClaude({
            model: MODELS.capable,
            max_tokens: 300,
            system,
            messages: [
              {
                role: "user",
                content: `Question I'm stuck on: ${String(question).slice(0, 400)}\n\nMy material:\n"""${material}"""`,
              },
            ],
          })
        ).trim();
        if (!out) return { ok: false, text: FETCH_FAILED };
        return { ok: true, text: out.slice(0, 700) };
      } catch (e) {
        return { ok: false, text: "err: " + (e instanceof Error ? e.message : String(e)) };
      }
    },
    [materialFor],
  );

  // --- ask my material: a standalone lookup over the whole corpus ---------------
  const [askQuery, setAskQuery] = useState("");
  const [askBusy, setAskBusy] = useState(false);
  const [askResult, setAskResult] = useState("");

  const askMaterial = useCallback(
    async (question: string): Promise<HintResult | null> => {
      const q = (question || "").trim();
      if (!q || askBusy) return null;
      setAskBusy(true);
      const keys = items.filter((i) => i.status !== "decision").map((i) => noteKey(i.id));
      const res = await fetchHint(q, keys, ASK_MATERIAL_SYSTEM);
      setAskResult(res.text);
      setAskBusy(false);
      return res;
    },
    [askBusy, items, fetchHint],
  );

  const clearAsk = useCallback(() => {
    setAskResult("");
    setAskQuery("");
  }, []);

  return { fetchHint, askQuery, setAskQuery, askBusy, askResult, askMaterial, clearAsk };
}
