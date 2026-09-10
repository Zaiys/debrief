/**
 * Entry keys.
 *
 * Every reviewable or linkable thing has a stable string key: notes are
 * `n<id>`, decisions `d<id>`, cards `c<id>`, book chapters `b<id>`, chats `s<id>`.
 * Links, sessions and gap targets all refer to these keys.
 */

export const noteKey = (id: number) => `n${id}`;
export const decisionKey = (id: number) => `d${id}`;
export const cardKey = (id: number) => `c${id}`;
export const chapterKey = (id: number) => `b${id}`;
export const chatKey = (id: number) => `s${id}`;

export const isNoteKey = (key: string) => key.startsWith("n");
export const isChapterKey = (key: string) => key.startsWith("b");

export const idOf = (key: string): number => Number(key.slice(1));

/** First line of a note, stripped of the "Q: " prefix tutor questions carry. */
export const topicOf = (text: string): string =>
  text
    .split("\n")[0]
    .replace(/^Q:\s*/i, "")
    .trim();
