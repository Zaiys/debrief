import { useCallback, useState } from "react";

import { callClaude, parseJsonArray } from "@/api/client";
import { MODELS, RESEARCH_SCOUT_SYSTEM, WEB_SEARCH_TOOL } from "@/api/prompts";
import type { Item } from "@/types";

import { newRawItem } from "../notes/items";

interface Args {
  items: Item[];
  persist: (next: Item[]) => void;
  setSaveNote: (s: string) => void;
}

export interface ScoutResult {
  /** The reading-map note that was filed, or null when no solid sources were found. */
  item: Item | null;
  spoken: string;
}

interface ScoutSource {
  name: string;
  url: string;
  quote: string;
  label: string;
}

export type ResearchScout = ReturnType<typeof useResearchScout>;

/**
 * Finds where to read about a topic — source names, working links, one
 * verbatim fragment each — and files them as a single raw reading-map note.
 * Like every raw note it never enters review until rebuilt.
 */
export function useResearchScout({ items, persist, setSaveNote }: Args) {
  const [busy, setBusy] = useState(false);

  const scout = useCallback(
    async (
      topic: string,
      opts: { baseItems?: Item[]; quiet?: boolean } = {},
    ): Promise<ScoutResult> => {
      const q = (topic || "").trim();
      if (!q || busy) return { item: null, spoken: "research skipped" };
      setBusy(true);
      let spoken: string;
      let created: Item | null = null;
      try {
        const text = await callClaude({
          model: MODELS.capable,
          max_tokens: 1500,
          system: RESEARCH_SCOUT_SYSTEM,
          messages: [{ role: "user", content: `Topic to scout: ${q.slice(0, 200)}` }],
          tools: [WEB_SEARCH_TOOL],
        });
        const arr = parseJsonArray(text);
        if (!arr) throw new Error("no sources returned");
        const sources: ScoutSource[] = (arr as Array<Record<string, unknown>>)
          .slice(0, 5)
          .map((r) => ({
            name: String(r.name || "").slice(0, 80),
            url: String(r.url || ""),
            quote: String(r.quote || "").slice(0, 200),
            label: String(r.label || "").slice(0, 80),
          }))
          .filter((r) => /^https?:\/\//.test(r.url) && r.name);
        if (!sources.length) {
          spoken = `I couldn't find solid sources on ${q} — nothing filed.`;
        } else {
          const body =
            `${q}\n\n` +
            sources.map((s) => `▸ ${s.name} — ${s.label}\n"${s.quote}"\n${s.url}`).join("\n\n");
          created = newRawItem(body.slice(0, 2400), { researchMap: true });
          persist([created, ...(opts.baseItems || items)]);
          spoken = `Found ${sources.length} solid source${sources.length > 1 ? "s" : ""} on ${q} — filed as a reading map.`;
        }
      } catch (e) {
        spoken = "Research didn't come back clean — try again.";
        if (!opts.quiet) setSaveNote("err: " + (e instanceof Error ? e.message : String(e)));
      }
      setBusy(false);
      return { item: created, spoken };
    },
    [busy, items, persist, setSaveNote],
  );

  /** Library button: scout and report in the status line. */
  const scoutFromLibrary = useCallback(
    async (topic: string) => {
      const r = await scout(topic);
      if (r.spoken !== "research skipped") setSaveNote(r.spoken);
    },
    [scout, setSaveNote],
  );

  return { busy, scout, scoutFromLibrary };
}
