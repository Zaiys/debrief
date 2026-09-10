import type { Item, Reviewable } from "@/types";

/**
 * Spoken briefings. Template text over counts and the student's own titles —
 * nothing generated, so nothing can be wrong about their data.
 */

/**
 * One recommended first action, by priority:
 * overdue decision > review with the nearest exam > weakest due item > oldest raw note.
 */
export const computeDayAction = (
  dueNow: Reviewable[],
  items: Item[],
  examDaysOf: (r: Reviewable) => number | null,
): string => {
  const decDue = dueNow.filter((r) => r.kind === "decision");
  const revDue = dueNow.filter((r) => r.kind !== "decision");
  const rawNotes = items.filter((i) => i.status === "raw");

  if (decDue.length) {
    const d = [...decDue].sort((a, b) => a.sr.due - b.sr.due)[0];
    return `resolve your decision — ${d.kind === "decision" ? d.item.text.slice(0, 60) : d.title}`;
  }
  const withExam = revDue
    .filter((r) => examDaysOf(r) !== null)
    .sort((a, b) => (examDaysOf(a) ?? 0) - (examDaysOf(b) ?? 0));
  if (withExam.length) {
    const r = withExam[0];
    const days = examDaysOf(r) ?? 0;
    return `review ${r.title.slice(0, 60)} — exam in ${days} day${days === 1 ? "" : "s"}`;
  }
  if (revDue.length) {
    const weakest = [...revDue].sort((a, b) => a.sr.idx - b.sr.idx)[0];
    return `review ${weakest.title.slice(0, 60)} — your weakest due item`;
  }
  if (rawNotes.length) {
    const oldest = [...rawNotes].sort(
      (a, b) => new Date(a.ts).getTime() - new Date(b.ts).getTime(),
    )[0];
    return `rebuild your oldest raw note — ${oldest.text.slice(0, 60)}`;
  }
  return "";
};

export const greeting = (userName: string, dueCount: number): string => {
  const h = new Date().getHours();
  const part = h < 12 ? "Morning" : h < 18 ? "Afternoon" : "Evening";
  const n = userName ? ", " + userName : "";
  const due = dueCount ? ` You've got ${dueCount} due for review.` : "";
  const opts = [
    `${part}${n}. How can I help today?${due}`,
    `Welcome back${n}. What's going on today?${due}`,
    `${part}${n}. What are we working on?${due}`,
    `Good to have you${n}.${due} Where do we start — a question, a dump, or a drill?`,
  ];
  return opts[Math.floor(Math.random() * opts.length)];
};

/** The once-a-day morning brief. */
export const composeBrief = (
  userName: string,
  dueNow: Reviewable[],
  items: Item[],
  dayAction: string,
): string => {
  const decDue = dueNow.filter((r) => r.kind === "decision").length;
  const revDue = dueNow.filter((r) => r.kind !== "decision").length;
  const rawCount = items.filter((i) => i.status === "raw").length;
  let brief = `Morning${userName ? " " + userName : ""}.`;
  if (decDue || revDue || rawCount) {
    const parts: string[] = [];
    if (revDue) parts.push(`${revDue} review${revDue > 1 ? "s" : ""} due`);
    if (decDue) parts.push(`${decDue} decision${decDue > 1 ? "s" : ""} to resolve`);
    if (rawCount) parts.push(`${rawCount} raw note${rawCount > 1 ? "s" : ""} waiting`);
    brief += ` Today: ${parts.join(", ")}.`;
    if (dayAction) brief += ` First: ${dayAction}.`;
  }
  brief += " Questions, test yourself, or something new?";
  return brief;
};

export const SIGN_OFFS = [
  "You're welcome — go get it done.",
  "Anytime. She's ready when you are.",
  "Good luck out there.",
  "Done here. Back to it.",
];

export const microCopy = (hour: number): string =>
  hour < 5
    ? "late night — one last thought before sleep?"
    : hour < 12
      ? "morning — a clear head is good for recall"
      : hour < 18
        ? "afternoon — a fine moment for a quick review"
        : "evening — close one loop before the day ends";
