/**
 * Domain model.
 *
 * Everything the app persists is described here. The shapes are deliberately
 * flat and JSON-friendly: the backup file is literally `Backup` serialised.
 */

// ---------------------------------------------------------------------------
// Spaced repetition
// ---------------------------------------------------------------------------

/** Position on the interval ladder plus the next due time (epoch ms). `idx: -1` = never reviewed. */
export interface SR {
  idx: number;
  due: number;
}

export type Grade = "again" | "hard" | "good" | "easy";

/** One completed review. `pred` is the user's own call before revealing the answer. */
export interface ReviewRecord {
  text: string;
  ok: boolean;
  grade: Grade;
  pred: boolean | null;
  hints: number;
  ts: string;
}

// ---------------------------------------------------------------------------
// Notes, decisions, cards
// ---------------------------------------------------------------------------

export interface Resource {
  title: string;
  url: string;
  kind: "video" | "article";
}

export interface Gap {
  text: string;
  done: boolean;
  ts: string;
  resources?: Resource[];
}

/** Lecture material attached to a note. The officer questions from it; it is never summarised. */
export interface Source {
  name: string;
  text: string;
}

export interface Card {
  id: number;
  q: string;
  a: string;
  sr?: SR;
  reviews?: ReviewRecord[];
}

export type Verdict = "called" | "partly" | "missed";

export interface Decision {
  expect: string;
  resolveAt: number;
  outcome?: string;
  verdict?: Verdict;
  resolvedAt?: string;
}

export type ItemStatus = "raw" | "rebuilt" | "decision";

export interface Item {
  id: number;
  text: string;
  status: ItemStatus;
  rebuild: string;
  ts: string;
  sr?: SR;
  reviews?: ReviewRecord[];
  gaps?: Gap[];
  sources?: Source[];
  cards?: Card[];
  decision?: Decision;
  topic?: string;
  examId?: number | null;
  /** Created by tutor mode: the body is the user's own questions, never model output. */
  taught?: boolean;
  /** A reading map produced by the research scout. */
  researchMap?: boolean;
  /** A diagram was shown for this topic; the user should redraw it from memory. */
  visual?: boolean;
  /** A checkpoint drill is offered before moving on. */
  checkpointPending?: boolean;
  /** Epoch ms of a "remind me to rebuild" nudge set from the assistant. */
  nudgeAt?: number;
}

// ---------------------------------------------------------------------------
// Books
// ---------------------------------------------------------------------------

export interface Chapter {
  id: number;
  label: string;
  recap: string;
  ts: string;
  sr?: SR;
  reviews?: ReviewRecord[];
  gaps?: Gap[];
}

export interface BookMeta {
  year?: string;
  publisher?: string;
  pages?: number | null;
  description?: string;
  categories?: string;
}

export interface Book {
  id: number;
  title: string;
  author: string;
  chapters: Chapter[];
  meta?: BookMeta;
  progress?: number;
  /** Entry key of the chapter whose checkpoint drill is still pending. */
  checkpointPending?: string | null;
}

export interface BookLookupResult {
  title: string;
  author: string;
  year: string;
  publisher: string;
  pages: number | null;
  description: string;
  categories: string;
}

// ---------------------------------------------------------------------------
// Debrief sessions
// ---------------------------------------------------------------------------

export type Role = "user" | "assistant";

export interface ChatMessage {
  role: Role;
  content: string;
  /** Seed prompts and hint markers are part of the transcript but not shown. */
  hidden?: boolean;
}

export type SessionMode = "debrief" | "quiz" | "feynman" | "drill";

export interface Session {
  id: number;
  title: string;
  msgs: ChatMessage[];
  ts: string;
  /** Entry key the session was about, if any. */
  sourceKey: string | null;
  mode: SessionMode;
  /** Entry keys covered by a mixed drill. */
  topics: string[] | null;
}

// ---------------------------------------------------------------------------
// Misc persisted records
// ---------------------------------------------------------------------------

export interface Link {
  a: string;
  b: string;
  note?: string;
}

export interface FocusEntry {
  ts: string;
  mins: number;
}

export interface Exam {
  id: number;
  name: string;
  /** ISO date (yyyy-mm-dd). */
  date: string;
}

export interface FlagLog {
  spokenDay: string;
  history: Record<string, string>;
}

/** The export/restore file. */
export interface Backup {
  exported: string;
  items: Item[];
  books: Book[];
  sessions: Session[];
  links: Link[];
  focusLog: FocusEntry[];
  exams: Exam[];
}

// ---------------------------------------------------------------------------
// Derived views
// ---------------------------------------------------------------------------

interface ReviewableBase {
  key: string;
  title: string;
  /** What is revealed after the attempt: the note text, card answer, or recap. */
  source: string;
  sr: SR;
}

export type Reviewable =
  | (ReviewableBase & { kind: "note"; item: Item })
  | (ReviewableBase & { kind: "decision"; item: Item })
  | (ReviewableBase & { kind: "card"; item: Item; card: Card })
  | (ReviewableBase & { kind: "book"; book: Book; ch: Chapter });

interface EntryBase {
  key: string;
  title: string;
  body: string;
}

/** Everything the Library can show. */
export type Entry =
  | (EntryBase & { kind: "decision"; item: Item })
  | (EntryBase & { kind: "note"; item: Item })
  | (EntryBase & { kind: "book"; book: Book; ch: Chapter })
  | (EntryBase & { kind: "chat"; session: Session });

export interface Flag {
  id: string;
  text: string;
}

// ---------------------------------------------------------------------------
// Assistant contract
// ---------------------------------------------------------------------------

export type Domain = "learning" | "life";

export type OpenTarget =
  "dump" | "focus" | "rebuild" | "debrief" | "library" | "books" | "map" | "review" | "stats";

export type ActionStep =
  | { type: "dump"; text: string; link_key: string }
  | { type: "research"; topic: string }
  | { type: "link"; from: string; to: string }
  | { type: "nudge"; key: string; days: number }
  | { type: "timer"; minutes: number }
  | { type: "open"; target: OpenTarget };

/** The JSON object the assistant replies with. Every field is optional except `end`, which is normalised. */
export interface AssistantReply {
  say?: string;
  domain?: Domain;
  mode?: "tutor" | "chat";
  topic?: string;
  actions?: unknown;
  offer_visual?: boolean;
  end: boolean;
  /** Vision replies */
  kind?: "question" | "slide" | "life";
  ocr?: string;
  /** Visual replies */
  svg?: string;
  caption?: string;
  /** Legacy single-action shape, still accepted. */
  action?: string;
  dump_text?: string;
  link_key?: string;
}

// ---------------------------------------------------------------------------
// Voice & media
// ---------------------------------------------------------------------------

/** One selectable voice, whichever engine provides it. */
export interface VoiceOption {
  /** Engine-specific identifier: a `voiceURI` for the browser, a reference id for Fish Audio. */
  id: string;
  name: string;
  lang: string;
}

/** A downscaled photo held in memory for a single vision request. */
export interface ImagePayload {
  data: string;
  mediaType: string;
  preview: string;
}

export interface Visual {
  svg: string;
  caption: string;
  domain: Domain;
  topic: string;
}
