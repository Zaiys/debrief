import type { Book, Chapter, Item, Reviewable } from "@/types";

/**
 * Seed messages — the first user turn that puts the officer into a mode.
 *
 * Every mode reuses the same officer, verdict and gap machinery; the seed only
 * frames the exercise and hands over the student's own material.
 */

const sourcesBlock = (item: Item | null | undefined, cap: number, framing: string) =>
  item?.sources?.length
    ? ` ${framing} """${item.sources
        .map((x) => x.text)
        .join("\n")
        .slice(0, cap)}"""`
    : "";

export const debriefSeed = (item: Item, memory: string): string => {
  const src = sourcesBlock(
    item,
    2800,
    "I've attached my course material for this topic — question me against it and use it to spot what I've missed or got wrong, but never summarise or read it back to me:",
  );
  return `I want to explain this to you and have you debrief me on it: "${item.text.slice(0, 200)}".${src}${memory} Here's my explanation: ${item.rebuild ? item.rebuild : "(I'll start now.)"}`;
};

export const chapterSeed = (book: Book, ch: Chapter, memory: string): string => {
  const meta = book.meta || {};
  const metaLine = `${book.author ? ` by ${book.author}` : ""}${meta.year ? `, published ${meta.year}` : ""}${meta.publisher ? ` (${meta.publisher})` : ""}${meta.categories ? `. Genre: ${meta.categories}` : ""}`;
  const aboutLine = meta.description
    ? ` For your context, the book's official description: "${meta.description.slice(0, 500)}".`
    : "";
  return `We're doing a book debrief. Book: "${book.title}"${metaLine}.${aboutLine} I have read up to and including ${ch.label}. IMPORTANT: never reveal, hint at, or ask about anything that happens after this point in the book — absolutely no spoilers. Here is my recap of ${ch.label}, from memory: "${ch.recap}".${memory} Question me on my understanding of this chapter — what happened, why it matters, how it connects to earlier chapters, what I think the author is doing.`;
};

const CHECKPOINT_RULES =
  "Ask me 3 short, specific questions ONE AT A TIME about this material, waiting for my answer each time. Don't confirm or correct between questions — just move to the next one. After my 3rd answer, give a verdict: which answers were solid, which were wrong or shaky, and what I should review.";

export const noteCheckpointSeed = (item: Item, memory: string): string => {
  const src = sourcesBlock(item, 2400, "Base your questions on my attached course material:");
  return `Checkpoint drill. ${CHECKPOINT_RULES} My note: "${item.text.slice(0, 400)}"${src}${memory}`;
};

export const chapterCheckpointSeed = (book: Book, ch: Chapter, memory: string): string =>
  `Checkpoint drill on a book chapter. Book: "${book.title}"${book.author ? " by " + book.author : ""}. I have read up to and including ${ch.label}. IMPORTANT: never reveal, hint at, or ask about anything that happens after this point in the book — absolutely no spoilers. Ask me 3 short, specific questions ONE AT A TIME about this chapter, based on my recap, waiting for my answer each time. Don't confirm or correct between questions — just move to the next one. After my 3rd answer, give a verdict: which answers were solid, which were wrong or shaky, and what I should review. My recap of ${ch.label}, from memory: "${ch.recap.slice(0, 800)}"${memory}`;

export const quizSeed = (r: Reviewable, memory: string, asked: string[]): string => {
  const src =
    r.kind === "note"
      ? sourcesBlock(
          r.item,
          2400,
          "Base your questions on my attached course material where possible:",
        )
      : "";
  const askedBlock = asked.length
    ? ` NEVER repeat or closely paraphrase questions from our past sessions on this topic — fresh angles only (application, example, counterexample, comparison, edge case). Previously asked: "${asked.join(" | ").slice(0, 1200)}"`
    : "";
  return `Rapid-fire self-test. Ask me 5 short, specific questions ONE AT A TIME about this note of mine, waiting for my answer each time. Don't confirm or correct between questions — just move to the next one. After my 5th answer, give a verdict: which answers were solid, which were wrong or shaky, and what I should review. My note: "${r.source.slice(0, 400)}"${src}${memory}${askedBlock}`;
};

export const feynmanSeed = (r: Reviewable): string => {
  const src =
    r.kind === "note"
      ? sourcesBlock(
          r.item,
          1800,
          "Use my attached course material to judge whether my simple explanation actually covers what matters — and flag anything important I skip:",
        )
      : "";
  return `Feynman round. I'm going to explain this topic as simply as I can, as if you're a curious 12-year-old. Your job: interrupt me whenever I use jargon or anything a 12-year-old wouldn't understand, and ask me to say it more simply or ask "but why?". Topic (from my own note): "${r.source.slice(0, 300)}".${src} Ask me to begin.`;
};

export interface DrillTopic {
  r: Reviewable;
  weakness: number;
}

export const drillSeed = (topics: DrillTopic[], asked: string[]): string => {
  const askedBlock = asked.length
    ? ` NEVER repeat or closely paraphrase any question you've asked me in past drills — come at each topic from a fresh angle every time (definition, application, real example, counterexample, comparison, edge case). Previously asked: "${asked.join(" | ").slice(0, 1500)}"`
    : " Vary your angles: definition, application, real example, counterexample, comparison, edge case.";
  const list = topics
    .map(
      (t, i) =>
        `(${i + 1}) ${t.r.title} (weakness ${t.weakness.toFixed(1)}): "${t.r.source.slice(0, 160)}"`,
    )
    .join(" ");
  return `Interleaved drill across ${topics.length} of my topics. Ask me ONE short question at a time, jumping between topics in an unpredictable order — never two questions on the same topic in a row — about 2 questions per topic. CRITICAL: never name, announce, or hint at which topic a question belongs to — ask it cold, because identifying the topic myself is part of the test. HINTS: if I reply exactly "hint" the first time on a question, answer with ONLY "Topic: " followed by the topic name — nothing more — and wait. If I say "hint" again on the same question, answer with "Clue: " followed by ONE short clue that points toward the answer — a nudge, never the answer itself — then wait. Don't confirm or correct between questions. At the end, give a per-topic verdict: solid, shaky, or wrong — repeat each topic's weakness score exactly as I list it below, and note where I needed hints.${askedBlock} My topics: ${list}`;
};

/** The transcript marker left when the student used a verbatim hint from their own material. */
export const HINT_USED_MARKER =
  "(For that question I used a hint quoted verbatim from my own material.)";
