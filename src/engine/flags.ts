import { DAY, daysBetweenKeys } from "@/lib/dates";
import { topicOf } from "@/lib/keys";
import type { Book, Exam, Flag, FlagLog, Item } from "@/types";

/**
 * Proactive flags — things worth saying out loud when the assistant opens.
 * Pure data rules over stored records; never model analysis of content.
 */
export const FLAG_RULES = {
  /** exam within N days… */
  EXAM_DAYS: 10,
  /** …with an assigned note below this ladder position */
  FRAGILE_SR_LEVEL: 3,
  /** topic asked about ≥ N times, never rebuilt */
  ASK_COUNT: 3,
  /** last N predictions (the window must be full) */
  CALIB_WINDOW: 10,
  /** confidence% − recall% ≥ N points */
  CALIB_GAP_POINTS: 30,
  /** never speak the same flag again within N days */
  REPEAT_COOLDOWN_DAYS: 3,
  /** at most one spoken flag per calendar day */
  MAX_SPOKEN_PER_DAY: 1,
} as const;

interface FlagInput {
  items?: Item[];
  books?: Book[];
  exams?: Exam[];
  now?: number;
}

/** Priority-ordered: exam pressure, then repeated asking, then calibration drift. */
export const computeFlags = ({
  items = [],
  books = [],
  exams = [],
  now = Date.now(),
}: FlagInput): Flag[] => {
  const flags: Flag[] = [];
  const srIdxOf = (i: Item) => (i.sr ? i.sr.idx : -1);

  // 1. An exam within the window with a still-fragile note assigned to it (nearest exam first).
  [...exams]
    .filter((ex) => ex.date)
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
    .forEach((ex) => {
      const days = Math.ceil((new Date(ex.date).getTime() - now) / DAY);
      if (days < 0 || days > FLAG_RULES.EXAM_DAYS) return;
      const fragile = items
        .filter(
          (i) =>
            i.examId === ex.id &&
            i.status !== "decision" &&
            srIdxOf(i) < FLAG_RULES.FRAGILE_SR_LEVEL,
        )
        .sort((a, b) => srIdxOf(a) - srIdxOf(b));
      if (!fragile.length) return;
      flags.push({
        id: `exam:${ex.id}:${fragile[0].id}`,
        text: `your ${ex.name} is in ${days} day${days === 1 ? "" : "s"} and ${topicOf(fragile[0].text).slice(0, 50)} is still fragile`,
      });
    });

  // 2. A topic asked about repeatedly (tutor questions, research maps, "Q:" captures) but never rebuilt.
  const asks: Record<string, { topic: string; n: number }> = {};
  items
    .filter((i) => i.status === "raw")
    .forEach((i) => {
      const isAsk = i.taught || i.researchMap || /^Q:/i.test(i.text);
      if (!isAsk) return;
      const topic = topicOf(i.text);
      if (!topic) return;
      const n = i.taught ? Math.max(1, (i.text.match(/^Q: /gm) || []).length) : 1;
      const key = topic.toLowerCase();
      asks[key] = asks[key] || { topic, n: 0 };
      asks[key].n += n;
    });
  Object.values(asks)
    .filter((a) => a.n >= FLAG_RULES.ASK_COUNT)
    .sort((a, b) => b.n - a.n)
    .forEach((a) => {
      const ord = a.n === 3 ? "third" : `${a.n}th`;
      flags.push({
        id: `asked:${a.topic.toLowerCase().slice(0, 40)}`,
        text: `${ord} time on ${a.topic.slice(0, 50)} — still not rebuilt`,
      });
    });

  // 3. Calibration: confidence running well ahead of recall over the last N predictions.
  const recs = [
    ...items.flatMap((i) => i.reviews || []),
    ...items.flatMap((i) => (i.cards || []).flatMap((c) => c.reviews || [])),
    ...books.flatMap((b) => (b.chapters || []).flatMap((c) => c.reviews || [])),
  ]
    .filter((r) => typeof r.pred === "boolean" && r.ts)
    .sort((a, b) => new Date(b.ts).getTime() - new Date(a.ts).getTime())
    .slice(0, FLAG_RULES.CALIB_WINDOW);
  if (recs.length >= FLAG_RULES.CALIB_WINDOW) {
    const conf = (recs.filter((r) => r.pred).length / recs.length) * 100;
    const recall = (recs.filter((r) => r.ok).length / recs.length) * 100;
    if (conf - recall >= FLAG_RULES.CALIB_GAP_POINTS) {
      flags.push({ id: "calib", text: "your confidence is running ahead of your recall lately" });
    }
  }
  return flags;
};

/** Which flag, if any, to speak now: one per day, and never the same flag within the cooldown. */
export const pickSpokenFlag = (
  flags: Flag[] | null | undefined,
  log: FlagLog | null | undefined,
  todayKey: string,
): Flag | null => {
  if (!flags || !flags.length) return null;
  if (log && log.spokenDay === todayKey) return null;
  const history = (log && log.history) || {};
  return (
    flags.find(
      (f) =>
        !history[f.id] ||
        daysBetweenKeys(history[f.id], todayKey) >= FLAG_RULES.REPEAT_COOLDOWN_DAYS,
    ) || null
  );
};
