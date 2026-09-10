import type { Book, Item, Session } from "@/types";

/**
 * Context blocks appended to system prompts. Template text over the student's
 * own stored data — counts and titles — never model-generated content.
 */

/** The student's recent archive, capped for cost. The officer may reference it but only to ask. */
export const buildDigest = (items: Item[], books: Book[], sessions: Session[]): string => {
  const lines: string[] = [];
  items
    .slice(0, 10)
    .forEach((i) =>
      lines.push(
        `- note: ${i.text.slice(0, 90)}${i.rebuild ? " | their rebuild: " + i.rebuild.slice(0, 90) : ""}`,
      ),
    );
  books.forEach((b) =>
    b.chapters
      .slice(-2)
      .forEach((ch) => lines.push(`- book "${b.title}" ${ch.label}: ${ch.recap.slice(0, 90)}`)),
  );
  sessions
    .slice(0, 5)
    .forEach((s) => lines.push(`- past debrief session: ${s.title.slice(0, 90)}`));
  if (!lines.length) return "";
  return `\n\nCONTEXT — the student's own saved notes (their archive). When relevant or when asked, reference these to connect topics, ask linking questions, or quiz them on past material — still questions only, never explanations:\n${lines.slice(0, 15).join("\n")}`;
};

/** The officer's last words on this topic, so she re-probes the same weak points first. */
export const lastVerdictFor = (sessions: Session[], key: string): string => {
  const past = sessions.filter((x) => x.sourceKey === key);
  if (!past.length) return "";
  const lastMsg = [...past[0].msgs].reverse().find((m) => m.role === "assistant");
  return lastMsg ? lastMsg.content.slice(0, 350) : "";
};

export const memoryBlockFor = (sessions: Session[], key: string): string => {
  const v = lastVerdictFor(sessions, key);
  return v
    ? ` For your memory — in our previous session on this topic, your last words to me were: "${v}". Re-probe exactly those weak points before anything new.`
    : "";
};

/** First lines of the officer's past questions, so repeat sessions come from fresh angles. */
export const pastAskedIn = (sessions: Session[]): string[] =>
  sessions
    .flatMap((x) =>
      x.msgs
        .filter((m) => m.role === "assistant")
        .map((m) => m.content.split("\n")[0].slice(0, 90)),
    )
    .slice(0, 30);

export interface MentorFactsInput {
  streak: number;
  longestStreak: number;
  reviewsToday: number;
  rawNeverRebuilt: number;
  taughtOpen: string[];
}

/** Concrete facts for honest praise and hard truths; the assistant may cite them, never recite them. */
export const mentorFacts = ({
  streak,
  longestStreak,
  reviewsToday,
  rawNeverRebuilt,
  taughtOpen,
}: MentorFactsInput): string => {
  const lines = [
    `current streak ${streak} day${streak === 1 ? "" : "s"}, longest ever ${longestStreak}${streak > 0 && streak >= longestStreak ? " — this IS the longest" : ""}`,
    `${reviewsToday} review${reviewsToday === 1 ? "" : "s"} done today`,
    `${rawNeverRebuilt} raw note${rawNeverRebuilt === 1 ? "" : "s"} never rebuilt`,
    taughtOpen.length
      ? `AI-taught topics still not rebuilt: ${taughtOpen.join("; ")}`
      : "no AI-taught topics waiting",
  ];
  return `\n\nFACTS — for concrete praise and hard truths, use only when relevant, never recite: ${lines.join(" · ")}.`;
};
