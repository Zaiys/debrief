import { useCallback, useRef, useState } from "react";

import { NoAccessError, callClaude } from "@/api/client";
import { COACH_SYSTEM, MODELS, WEB_SEARCH_TOOL } from "@/api/prompts";
import { runGapExtraction } from "@/engine/gaps";
import { chapterKey, isChapterKey, isNoteKey, noteKey } from "@/lib/keys";
import { useSpeech } from "@/speech";
import type { DebriefStore } from "@/store/useDebriefStore";
import type { ChatMessage, Item, Session, SessionMode } from "@/types";

import type { HintResult } from "../hints/useMaterialHints";
import { buildDigest, memoryBlockFor } from "./context";
import { HINT_USED_MARKER, chapterCheckpointSeed, debriefSeed, noteCheckpointSeed } from "./seeds";

/**
 * What the officer says when a turn could not reach the model. A missing key
 * is a setup problem, not a dropped connection, and is worded as such.
 */
const failureReply = (e: unknown, resume: string): string => {
  if (e instanceof NoAccessError) {
    return `I can't run a debrief without AI access — ${e.message}. Then ${resume.charAt(0).toLowerCase() + resume.slice(1)}`;
  }
  return `Connection dropped. ${resume} err: ${e instanceof Error ? e.message : String(e)}`;
};

interface Args {
  store: DebriefStore;
  /** Speak the officer's reply, when voice replies are on. */
  speakReply: (text: string) => void;
  /** Bring the Debrief tab on screen. */
  show: () => void;
  fetchHint: (question: string, keys: string[]) => Promise<HintResult>;
}

export interface SessionMeta {
  source: string | null;
  mode: SessionMode | null;
  title?: string;
  topics?: string[] | null;
}

export type Coach = ReturnType<typeof useCoach>;

const WORKING = "working…";
const EMPTY_META: SessionMeta = { source: null, mode: null };
const DONE_RE = /\b(i'?m\s*done|im\s*done|finished|that's it|feedback please|verdict)\b/i;

/**
 * The live debrief with the officer: the transcript, session persistence,
 * gap extraction, and the seeds that put her into quiz / drill / checkpoint modes.
 */
export function useCoach({ store, speakReply, show, fetchHint }: Args) {
  const { items, books, sessions, persist, persistBooks, persistSessions, setSaveNote } = store;

  const [msgs, setMsgs] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [gapStatus, setGapStatus] = useState("");
  const [gapPrompt, setGapPrompt] = useState(false);
  const speech = useSpeech((t) => setInput((p) => (p ? p + " " : "") + t.trim()));

  const sessionIdRef = useRef<number | null>(null);
  // The ref is read by async handlers in the same tick they set it; the state mirrors it for rendering.
  const metaRef = useRef<SessionMeta>(EMPTY_META);
  const [meta, setMetaState] = useState<SessionMeta>(EMPTY_META);
  const setMeta = useCallback((m: SessionMeta) => {
    metaRef.current = m;
    setMetaState(m);
  }, []);

  const digest = useCallback(() => buildDigest(items, books, sessions), [items, books, sessions]);
  const memoryFor = useCallback((key: string) => memoryBlockFor(sessions, key), [sessions]);

  // --- drill hints from own material ---------------------------------------------
  const [drillHint, setDrillHint] = useState("");
  const [drillHintBusy, setDrillHintBusy] = useState(false);

  // --- persistence -----------------------------------------------------------------
  const saveSession = useCallback(
    (finalMsgs: ChatMessage[]) => {
      if (!finalMsgs.length) return;
      let id = sessionIdRef.current;
      if (!id) {
        id = Date.now();
        sessionIdRef.current = id;
        const firstUser = finalMsgs.find((m) => m.role === "user");
        const meta = metaRef.current;
        const session: Session = {
          id,
          title: (meta.title || (firstUser ? firstUser.content : "Debrief session")).slice(0, 70),
          msgs: finalMsgs,
          ts: new Date().toISOString(),
          sourceKey: meta.source || null,
          mode: meta.mode || "debrief",
          topics: meta.topics || null,
        };
        persistSessions([session, ...sessions]);
      } else {
        persistSessions(sessions.map((s) => (s.id === id ? { ...s, msgs: finalMsgs } : s)));
      }
    },
    [sessions, persistSessions],
  );

  const resetLocal = useCallback(() => {
    setGapStatus("");
    setGapPrompt(false);
    setDrillHint("");
  }, []);

  const newSession = useCallback(() => {
    setMsgs([]);
    sessionIdRef.current = null;
    setMeta(EMPTY_META);
    resetLocal();
  }, [resetLocal, setMeta]);

  const loadSession = useCallback(
    (s: Session) => {
      setMsgs(s.msgs);
      sessionIdRef.current = s.id;
      setMeta({ source: s.sourceKey || null, mode: s.mode || "debrief", topics: s.topics || null });
      resetLocal();
      show();
    },
    [resetLocal, show, setMeta],
  );

  /** If the deleted chat is the live one, clear the transcript so it is not re-saved. */
  const onSessionDeleted = useCallback((id: number) => {
    if (sessionIdRef.current === id) {
      sessionIdRef.current = null;
      setMsgs([]);
    }
  }, []);

  // --- talking to the officer -----------------------------------------------------
  const ask = useCallback(
    (messages: ChatMessage[]) =>
      callClaude({
        model: MODELS.capable,
        max_tokens: 1000,
        system: COACH_SYSTEM + digest(),
        messages: messages.map((m) => ({ role: m.role, content: m.content })),
        tools: [WEB_SEARCH_TOOL],
      }),
    [digest],
  );

  const send = useCallback(
    async (text?: string) => {
      const content = (text ?? input).trim();
      if (!content || thinking) return;
      setDrillHint("");
      const next: ChatMessage[] = [...msgs, { role: "user", content }];
      setMsgs(next);
      setInput("");
      setThinking(true);
      let finalMsgs: ChatMessage[];
      try {
        const reply =
          (await ask(next)) || "Say that again — what's the core idea, in one sentence?";
        finalMsgs = [...next, { role: "assistant", content: reply }];
        setMsgs(finalMsgs);
        speakReply(reply);
        const meta = metaRef.current;
        const hasHome = meta.source || (meta.topics && meta.topics.length);
        const userDone = DONE_RE.test(content);
        const verdictish =
          /\bverdict\b/i.test(reply) ||
          (/\bsolid\b/i.test(reply) && /\b(shaky|wrong|gap)/i.test(reply));
        if (hasHome && (userDone || verdictish)) setGapPrompt(true);
      } catch (e) {
        finalMsgs = [
          ...next,
          { role: "assistant", content: failureReply(e, "Repeat your last point.") },
        ];
        setMsgs(finalMsgs);
      }
      saveSession(finalMsgs);
      setThinking(false);
    },
    [input, thinking, msgs, ask, speakReply, saveSession],
  );

  /** Start a fresh session from a seed message (the first user turn, usually hidden). */
  const beginSession = useCallback(
    async (nextMeta: SessionMeta, seed: string, hidden = false) => {
      show();
      setDrillHint("");
      sessionIdRef.current = null;
      setMeta(nextMeta);
      const first: ChatMessage[] = [{ role: "user", content: seed, hidden }];
      setMsgs(first);
      setThinking(true);
      let finalMsgs: ChatMessage[];
      try {
        const reply = (await ask(first)) || "Start from the top — what is it, in your own words?";
        finalMsgs = [...first, { role: "assistant", content: reply }];
        setMsgs(finalMsgs);
        speakReply(reply);
      } catch (e) {
        finalMsgs = [
          ...first,
          {
            role: "assistant",
            content: failureReply(e, "Start from the top — what is it, in your own words?"),
          },
        ];
        setMsgs(finalMsgs);
      }
      saveSession(finalMsgs);
      setThinking(false);
    },
    [ask, saveSession, speakReply, show, setMeta],
  );

  /** Debrief a note: the student explains, the officer only asks. */
  const startSession = useCallback(
    (item: Item | null) => {
      if (!item) {
        setMsgs([]);
        sessionIdRef.current = null;
        setMeta({ source: null, mode: "debrief" });
        show();
        return;
      }
      const key = noteKey(item.id);
      void beginSession({ source: key, mode: "debrief" }, debriefSeed(item, memoryFor(key)));
    },
    [beginSession, memoryFor, show, setMeta],
  );

  // --- checkpoints ------------------------------------------------------------------
  /** A 3-question drill on a note's new source material or a chapter recap. */
  const checkpointDrill = useCallback(
    (entryKey: string) => {
      if (isNoteKey(entryKey)) {
        const item = items.find((i) => noteKey(i.id) === entryKey);
        if (!item) return;
        void beginSession(
          { source: entryKey, mode: "quiz" },
          noteCheckpointSeed(item, memoryFor(entryKey)),
        );
        persist(
          items.map((i) => (noteKey(i.id) === entryKey ? { ...i, checkpointPending: false } : i)),
        );
      } else if (isChapterKey(entryKey)) {
        const book = books.find((b) => b.chapters.some((c) => chapterKey(c.id) === entryKey));
        const ch = book?.chapters.find((c) => chapterKey(c.id) === entryKey);
        if (!book || !ch) return;
        void beginSession(
          { source: entryKey, mode: "quiz" },
          chapterCheckpointSeed(book, ch, memoryFor(entryKey)),
        );
        persistBooks(books.map((b) => (b.id === book.id ? { ...b, checkpointPending: null } : b)));
      }
    },
    [items, books, beginSession, memoryFor, persist, persistBooks],
  );

  const dismissCheckpoint = useCallback(
    (entryKey: string) => {
      if (isNoteKey(entryKey)) {
        persist(
          items.map((i) => (noteKey(i.id) === entryKey ? { ...i, checkpointPending: false } : i)),
        );
      } else {
        persistBooks(
          books.map((b) =>
            b.checkpointPending === entryKey ? { ...b, checkpointPending: null } : b,
          ),
        );
      }
    },
    [items, books, persist, persistBooks],
  );

  // --- gaps ---------------------------------------------------------------------------
  const extract = useCallback(
    (msgList: ChatMessage[], source: string | null, topics: string[]) =>
      runGapExtraction({ msgList, source, topics, items, books, persist, persistBooks }),
    [items, books, persist, persistBooks],
  );

  const extractGaps = useCallback(async () => {
    const { source, topics } = metaRef.current;
    const drillTopics = topics || [];
    if ((!source && !drillTopics.length) || msgs.length < 2 || gapStatus === WORKING) return;
    setGapPrompt(false);
    setGapStatus(WORKING);
    setGapStatus(await extract(msgs, source, drillTopics));
  }, [msgs, gapStatus, extract]);

  const [gapBusyId, setGapBusyId] = useState<number | null>(null);
  const saveGapsFromChat = useCallback(
    async (sess: Session) => {
      if (gapBusyId) return;
      if (!sess.sourceKey && !(sess.topics && sess.topics.length)) {
        setSaveNote("This chat isn't attached to a topic — no home for its gaps.");
        return;
      }
      setGapBusyId(sess.id);
      setSaveNote(await extract(sess.msgs, sess.sourceKey || null, sess.topics || []));
      setGapBusyId(null);
    },
    [gapBusyId, extract, setSaveNote],
  );

  // --- hint from own material during a drill ------------------------------------------
  const drillMaterialHint = useCallback(async () => {
    if (drillHintBusy) return;
    const lastQ = [...msgs].reverse().find((m) => m.role === "assistant");
    const topics = metaRef.current.topics || [];
    if (!lastQ || !topics.length) return;
    setDrillHintBusy(true);
    const res = await fetchHint(lastQ.content, topics);
    setDrillHint(res.text);
    // Leave a marker in the transcript so the officer's verdict can count it.
    if (res.ok) setMsgs((m) => [...m, { role: "user", content: HINT_USED_MARKER, hidden: true }]);
    setDrillHintBusy(false);
  }, [drillHintBusy, msgs, fetchHint]);

  const mode = meta.mode;
  const hasHome = !!(meta.source || meta.topics?.length);

  return {
    msgs,
    setMsgs,
    input,
    setInput,
    thinking,
    speech,
    mode,
    hasHome,
    gapStatus,
    gapPrompt,
    setGapPrompt,
    gapBusyId,
    drillHint,
    drillHintBusy,
    drillMaterialHint,
    memoryFor,
    send,
    beginSession,
    startSession,
    newSession,
    loadSession,
    onSessionDeleted,
    checkpointDrill,
    dismissCheckpoint,
    extractGaps,
    saveGapsFromChat,
  };
}
