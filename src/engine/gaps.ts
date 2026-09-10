import { callClaude, parseJsonArray } from "@/api/client";
import { GAP_EXTRACTION_SYSTEM, MODELS, gapExtractionByTopicSystem } from "@/api/prompts";
import { chapterKey, idOf, isChapterKey, isNoteKey, noteKey } from "@/lib/keys";
import type { Book, ChatMessage, Gap, Item } from "@/types";

export interface GapExtractionArgs {
  msgList: ChatMessage[];
  /** Entry key the session was about (single-topic sessions). */
  source: string | null;
  /** Entry keys covered by a mixed drill (per-topic sorting). */
  topics?: string[] | null;
  items: Item[];
  books: Book[];
  persist: (items: Item[]) => unknown;
  persistBooks: (books: Book[]) => unknown;
}

const NOTHING = "No real gaps in this session — nothing saved";
const FAILED = "Couldn't extract gaps — try again after her verdict";

const transcriptOf = (msgs: ChatMessage[]) =>
  msgs.map((m) => (m.role === "user" ? "Student: " : "Officer: ") + m.content).join("\n");

/**
 * Turn a debrief transcript into concrete gaps pinned to their topics.
 *
 * The model only names what the student demonstrably got wrong; the app decides
 * where it lands and resets that topic's review clock. Returns a status line.
 */
export const runGapExtraction = async ({
  msgList,
  source,
  topics,
  items,
  books,
  persist,
  persistBooks,
}: GapExtractionArgs): Promise<string> => {
  try {
    const transcript = transcriptOf(msgList).slice(-6000);
    const now = new Date().toISOString();
    const drillTopics = topics || [];

    if (drillTopics.length) {
      const titleOf = (k: string): string => {
        if (isNoteKey(k)) {
          const i = items.find((x) => noteKey(x.id) === k);
          return i ? i.text.slice(0, 60) : k;
        }
        const found = books
          .flatMap((b) =>
            b.chapters.map((c) => ({ k: chapterKey(c.id), t: `${b.title} — ${c.label}` })),
          )
          .find((x) => x.k === k);
        return found ? found.t : k;
      };
      const topicList = drillTopics.map((k) => `${k} = "${titleOf(k)}"`).join("; ");
      const text = await callClaude({
        model: MODELS.fast,
        max_tokens: 700,
        system: gapExtractionByTopicSystem(topicList),
        messages: [{ role: "user", content: transcript }],
      });
      const arr = parseJsonArray(text);
      if (!arr) throw new Error("no json");
      if (!arr.length) return NOTHING;

      const byKey: Record<string, Gap[]> = {};
      (arr as Array<{ key?: unknown; gap?: unknown }>).slice(0, 8).forEach((o) => {
        if (o && o.key && o.gap && drillTopics.includes(String(o.key))) {
          (byKey[String(o.key)] ||= []).push({
            text: String(o.gap).slice(0, 160),
            done: false,
            ts: now,
          });
        }
      });
      const keys = Object.keys(byKey);
      if (!keys.length) return NOTHING;

      persist(
        items.map((i) =>
          byKey[noteKey(i.id)]
            ? { ...i, gaps: [...(i.gaps || []), ...byKey[noteKey(i.id)]], sr: { idx: 0, due: 0 } }
            : i,
        ),
      );
      persistBooks(
        books.map((b) => ({
          ...b,
          chapters: b.chapters.map((c) =>
            byKey[chapterKey(c.id)]
              ? {
                  ...c,
                  gaps: [...(c.gaps || []), ...byKey[chapterKey(c.id)]],
                  sr: { idx: 0, due: 0 },
                }
              : c,
          ),
        })),
      );
      const total = keys.reduce((n, k) => n + byKey[k].length, 0);
      return `✓ ${total} gap${total > 1 ? "s" : ""} sorted across ${keys.length} topic${keys.length > 1 ? "s" : ""} — all due for review again`;
    }

    const text = await callClaude({
      model: MODELS.fast,
      max_tokens: 500,
      system: GAP_EXTRACTION_SYSTEM,
      messages: [{ role: "user", content: transcript }],
    });
    const arr = parseJsonArray(text);
    if (!arr) throw new Error("no json");
    if (!arr.length) return NOTHING;

    const gapsNew: Gap[] = arr
      .slice(0, 6)
      .map((t) => ({ text: String(t).slice(0, 160), done: false, ts: now }));
    if (source && isNoteKey(source)) {
      const id = idOf(source);
      persist(
        items.map((i) =>
          i.id === id ? { ...i, gaps: [...(i.gaps || []), ...gapsNew], sr: { idx: 0, due: 0 } } : i,
        ),
      );
    } else if (source && isChapterKey(source)) {
      const id = idOf(source);
      persistBooks(
        books.map((b) => ({
          ...b,
          chapters: b.chapters.map((c) =>
            c.id === id
              ? { ...c, gaps: [...(c.gaps || []), ...gapsNew], sr: { idx: 0, due: 0 } }
              : c,
          ),
        })),
      );
    }
    return `✓ ${gapsNew.length} gap${gapsNew.length > 1 ? "s" : ""} pinned to the topic — it's due for review again`;
  } catch {
    return FAILED;
  }
};
