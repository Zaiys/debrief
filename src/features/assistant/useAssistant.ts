import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { callClaude, callClaudeStream, extractSay, type MessageRequest } from "@/api/client";
import { MODELS, WEB_SEARCH_TOOL, assistantSystem } from "@/api/prompts";
import {
  askedToRemember,
  confirmChain,
  isAffirmative,
  isCloser,
  parseActions,
  parseAssistantReply,
} from "@/engine/assistant";
import { computeFlags, pickSpokenFlag } from "@/engine/flags";
import { DAY, dayKey } from "@/lib/dates";
import { noteKey } from "@/lib/keys";
import { STORAGE_KEYS, readJSON, readString, writeJSON, writeString } from "@/lib/storage";
import {
  NativeSpeech,
  createSpeechStream,
  isNativePlatform,
  setPassiveListening,
  speak,
  speakThen,
  useSpeech,
  type SpeechStream,
} from "@/speech";
import type { DebriefStore } from "@/store/useDebriefStore";
import type { ActionStep, ChatMessage, FlagLog, Item, Link, OpenTarget } from "@/types";

import type { Navigation } from "@/app/useNavigation";
import type { Archive } from "../library/useArchive";
import { buildDigest, mentorFacts } from "../coach/context";
import type { FocusTimer } from "../focus/useFocusTimer";
import type { MaterialHints } from "../hints/useMaterialHints";
import { newRawItem } from "../notes/items";
import type { Progress } from "../progress/useProgress";
import type { ResearchScout } from "../research/useResearchScout";
import type { Review } from "../review/useReview";
import { SIGN_OFFS, composeBrief, computeDayAction, greeting } from "./briefing";
import type { OrbVoice } from "./orbVoice";
import { useVision } from "./useVision";
import { useVisual, type TutorThread } from "./useVisual";

interface Args {
  store: DebriefStore;
  nav: Navigation;
  clearCapture: () => void;
  focus: Pick<FocusTimer, "running" | "focusMins" | "start" | "startBlock">;
  review: Pick<Review, "dueNow" | "examDaysOf">;
  archive: Pick<Archive, "allEntries" | "entryByKey">;
  scout: Pick<ResearchScout, "scout">;
  hints: Pick<MaterialHints, "askMaterial">;
  progress: Pick<
    Progress,
    "streak" | "longestStreak" | "reviewsToday" | "rawNeverRebuilt" | "taughtOpen"
  >;
  /** Whether the app is currently speaking, so ambient listening never talks over playback. */
  speaking: boolean;
}

export type Assistant = ReturnType<typeof useAssistant>;

const SENTENCE_END = /[.!?]["')’]?\s/g;
const AMBIENT_MAX_BACKOFF_MS = 12_000;
const AMBIENT_HEALTHY_MS = 20_000;

const chime = () => {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ac = new Ctx();
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.connect(g);
    g.connect(ac.destination);
    o.frequency.value = 1320;
    g.gain.setValueAtTime(0.001, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.15, ac.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.35);
    o.start();
    o.stop(ac.currentTime + 0.4);
  } catch {
    /* audio unavailable */
  }
};

/**
 * The voice assistant behind the orb: conversation, commands, multi-step
 * actions, tutor threads, vision, diagrams, wake-word listening and the
 * once-a-day brief with proactive flags.
 */
export function useAssistant({
  store,
  nav,
  clearCapture,
  focus,
  review,
  archive,
  scout,
  hints,
  progress,
  speaking,
}: Args) {
  const {
    items,
    books,
    sessions,
    links,
    exams,
    persist,
    persistLinks,
    userName,
    orbClean,
    wakeWord,
    assistantName,
    voiceURI,
    bargeInOn,
  } = store;

  // --- orb state ----------------------------------------------------------------
  const [open, setOpen] = useState(true);
  const [thinking, setThinking] = useState(false);
  const [note, setNote] = useState("");
  const [say, setSay] = useState("");
  const [diag, setDiag] = useState("");
  const [msgs, setMsgs] = useState<ChatMessage[]>([]);

  // --- listening ----------------------------------------------------------------
  const handlerRef = useRef<(t: string) => void>(() => {});
  const passiveRef = useRef(false);
  /** Mirror of passiveRef for rendering. */
  const [passive, setPassiveState] = useState(false);
  const nameRef = useRef(assistantName);
  useEffect(() => {
    nameRef.current = assistantName;
  }, [assistantName]);
  const speechRef = useRef<ReturnType<typeof useSpeech> | null>(null);
  const ambientRetryRef = useRef(0);

  const setPassive = useCallback((v: boolean) => {
    passiveRef.current = v;
    setPassiveState(v);
    setPassiveListening(v, nameRef.current);
  }, []);

  const speech = useSpeech((t) => {
    if (passiveRef.current) {
      // Wake-word mode: transcripts are scanned for the name and otherwise discarded.
      if (t.toLowerCase().includes(nameRef.current.toLowerCase())) {
        setPassive(false);
        ambientRetryRef.current = 0; // a wake proves the session healthy
        chime();
        setTimeout(() => speechRef.current?.start(), 300);
      }
      return;
    }
    handlerRef.current(t);
  });
  useEffect(() => {
    speechRef.current = speech;
  }, [speech]);

  useEffect(() => {
    if (!open) return;
    const show = (msg: string) => setDiag(msg);
    if (isNativePlatform()) {
      NativeSpeech.available()
        .then(({ available }) => show("native plugin: registered · available=" + available))
        .catch((e: unknown) =>
          show(
            "native plugin: NOT registered (" + (e instanceof Error ? e.message : String(e)) + ")",
          ),
        );
    } else {
      show(
        "web speech api: " +
          (window.SpeechRecognition || window.webkitSpeechRecognition ? "present" : "absent"),
      );
    }
  }, [open]);

  const voice: OrbVoice = useMemo(
    () => ({
      speakThenListen: (text) => speakThen(text, voiceURI, () => speechRef.current?.start()),
      speakOnly: (text) => speak(text, voiceURI),
      stopListening: () => speechRef.current?.stop(),
      setThinking,
      showSay: (text) => {
        if (!orbClean) setSay(text);
      },
      setNote,
    }),
    [voiceURI, orbClean],
  );

  // --- tutor threads -------------------------------------------------------------
  // One raw note per tutored topic, marked taught, titled with the topic. The
  // body is the student's own questions only — the model never authors it.
  const tutorThreadRef = useRef<TutorThread | null>(null);
  const recordTutorAsk = useCallback(
    (topicRaw: string, userText: string) => {
      const topic = String(topicRaw).trim().slice(0, 60);
      const qLine = "Q: " + String(userText).trim().slice(0, 300);
      const th = tutorThreadRef.current;
      if (th && th.topic.toLowerCase() === topic.toLowerCase()) {
        persist(items.map((i) => (i.id === th.dumpId ? { ...i, text: i.text + "\n" + qLine } : i)));
      } else {
        const created = newRawItem(topic + "\n" + qLine, { taught: true });
        tutorThreadRef.current = { topic, dumpId: created.id };
        persist([created, ...items]);
      }
    },
    [items, persist],
  );

  const getTutorThread = useCallback(() => tutorThreadRef.current, []);
  const vision = useVision({ store, voice, recordTutorAsk });
  const visual = useVisual({ store, voice, getTutorThread });

  // --- navigation from the orb ----------------------------------------------------
  const route = useCallback(
    (intent: OpenTarget, sayText: string | null, opts: { start?: boolean } = {}) => {
      speech.stop();
      if (sayText) speak(sayText, voiceURI);
      setOpen(false);
      switch (intent) {
        case "dump":
          nav.setTab("today");
          clearCapture(); // capture always opens empty
          nav.scrollTo("capture");
          nav.focusCaptureBox();
          break;
        case "focus":
          nav.setTab("today");
          if (opts.start && !focus.running) focus.start();
          nav.scrollTo("focus");
          break;
        case "rebuild":
        case "library":
          nav.goToLibrary("notes");
          break;
        case "debrief":
          nav.setTab("coach");
          break;
        case "books":
          nav.goToLibrary("books");
          break;
        case "map":
          nav.goToLibrary("map");
          break;
        case "review":
          nav.setTab("today");
          nav.scrollTo("review");
          break;
        case "stats":
          nav.setTab("stats");
          break;
      }
    },
    [speech, voiceURI, nav, clearCapture, focus],
  );

  /** Silently close the orb and enter the app. */
  const diveIn = useCallback(() => {
    setPassive(false);
    speech.stop();
    setOpen(false);
    nav.setTab("today");
  }, [setPassive, speech, nav]);

  const reopen = useCallback(() => {
    setOpen(true);
    setMsgs([]);
    setSay("");
    setNote("");
    tutorThreadRef.current = null;
    visual.setOffer(null);
    visual.close();
  }, [visual]);

  // --- multi-step actions ----------------------------------------------------------
  // Sequential over a working copy so later steps see earlier results; a failed
  // step reports and the chain continues.
  const runActions = useCallback(
    async (steps: ActionStep[], ctx: { text: string; life: boolean }) => {
      const results: string[] = [];
      const failures: string[] = [];
      let workingItems: Item[] = items;
      let workingLinks: Link[] = links;
      let lastKey: string | null = null;

      const titleOf = (k: string) => {
        const e = archive.entryByKey(k);
        if (e) return e.title.slice(0, 40);
        const it = workingItems.find((i) => noteKey(i.id) === k);
        return it ? it.text.split("\n")[0].slice(0, 40) : k;
      };
      const resolveKey = (k: string | undefined): string | null => {
        if (k === "$last") return lastKey;
        if (!k) return null;
        if (archive.entryByKey(k) || workingItems.some((i) => noteKey(i.id) === k)) return k;
        const lk = String(k).toLowerCase();
        const hit =
          archive.allEntries.find((e) => e.title.toLowerCase().includes(lk)) ||
          workingItems
            .filter((i) => i.status !== "decision")
            .map((i) => ({ key: noteKey(i.id), title: i.text }))
            .find((e) => e.title.toLowerCase().includes(lk));
        return hit ? hit.key : null;
      };
      const link = (a: string, b: string) => {
        workingLinks = [
          ...workingLinks,
          { a, b, note: "connected by assistant — confirm the why yourself" },
        ];
        persistLinks(workingLinks);
      };

      for (const step of steps) {
        try {
          switch (step.type) {
            case "dump": {
              if (ctx.life && !askedToRemember(ctx.text)) {
                failures.push("didn't file — you didn't ask me to remember it");
                break;
              }
              const created = newRawItem(step.text, { id: Date.now() + results.length });
              workingItems = [created, ...workingItems];
              persist(workingItems);
              lastKey = noteKey(created.id);
              const to = step.link_key ? resolveKey(step.link_key) : null;
              if (to && to !== lastKey) {
                link(lastKey, to);
                results.push(`filed, linked to ${titleOf(to)}`);
              } else {
                results.push("filed");
              }
              break;
            }
            case "research": {
              const r = await scout.scout(step.topic, { baseItems: workingItems, quiet: true });
              if (r.item) {
                workingItems = [r.item, ...workingItems];
                lastKey = noteKey(r.item.id);
                results.push(`map filed on ${step.topic}`);
              } else {
                failures.push(`no solid sources on ${step.topic}`);
              }
              break;
            }
            case "link": {
              const a = resolveKey(step.from);
              const b = resolveKey(step.to);
              if (!a || !b || a === b) {
                failures.push("couldn't find what to link");
                break;
              }
              link(a, b);
              results.push(`linked to ${titleOf(b)}`);
              break;
            }
            case "nudge": {
              const k = resolveKey(step.key);
              if (!k || !k.startsWith("n")) {
                failures.push("couldn't find the note to nudge");
                break;
              }
              const id = Number(k.slice(1));
              workingItems = workingItems.map((i) =>
                i.id === id ? { ...i, nudgeAt: Date.now() + step.days * DAY } : i,
              );
              persist(workingItems);
              results.push(
                `rebuild nudge set for ${step.days === 1 ? "tomorrow" : "in " + step.days + " days"}${store.notifOn ? "" : " — notifications are off"}`,
              );
              break;
            }
            case "timer":
              focus.startBlock(step.minutes);
              results.push(`timer running, ${step.minutes} minutes`);
              break;
            case "open":
              route(step.target, null);
              results.push(`opened ${step.target}`);
              break;
          }
        } catch {
          failures.push(`${step.type} failed`);
        }
      }
      return { results, failures, lastKey };
    },
    [items, links, archive, persist, persistLinks, scout, focus, route, store.notifOn],
  );

  // --- a conversational turn ---------------------------------------------------------
  const facts = useCallback(
    () =>
      mentorFacts({
        streak: progress.streak,
        longestStreak: progress.longestStreak,
        reviewsToday: progress.reviewsToday,
        rawNeverRebuilt: progress.rawNeverRebuilt,
        taughtOpen: progress.taughtOpen,
      }),
    [progress],
  );

  const assistantTurn = useCallback(
    async (text: string) => {
      speech.stop();
      setThinking(true);
      setNote("");
      const userTurn: ChatMessage = { role: "user", content: text };
      const convo: ChatMessage[] = [...msgs, userTurn].slice(-8);
      let sayText = "";
      let saved = "";
      let over = false;
      let chainConf = "";

      // Streamed speech: sentences of "say" are spoken while the JSON is still
      // being written. One stream per turn; the buffered path on any failure.
      // Assigned from inside the streaming callback, so held in a box rather than a `let`.
      const box: { stream: SpeechStream | null; spokenUpto: number; streamedSay: string } = {
        stream: null,
        spokenUpto: 0,
        streamedSay: "",
      };
      const streamDone: { cb: (() => void) | null; fired: boolean } = { cb: null, fired: false };
      const feed = (partial: string) => {
        const { text: sayPart } = extractSay(partial);
        if (!sayPart) return;
        if (!box.stream) {
          box.stream = createSpeechStream(voiceURI, () => {
            if (streamDone.cb) streamDone.cb();
            else streamDone.fired = true;
          });
          setThinking(false);
          if (bargeInOn) void speech.start(); // barge-in: listen while she talks
        }
        box.streamedSay = sayPart.slice(0, 2000);
        const pending = box.streamedSay.slice(box.spokenUpto);
        let last = -1;
        let m: RegExpExecArray | null;
        SENTENCE_END.lastIndex = 0;
        while ((m = SENTENCE_END.exec(pending))) last = m.index + m[0].length;
        if (last > 0) {
          box.stream.push(pending.slice(0, last));
          box.spokenUpto += last;
        }
      };

      try {
        const entryIndex = archive.allEntries
          .slice(0, 30)
          .map((e) => `${e.key} = ${e.title.slice(0, 50)}`)
          .join("; ");
        const request: MessageRequest = {
          model: MODELS.fast,
          max_tokens: 1000,
          system: assistantSystem({
            userName,
            digest: buildDigest(items, books, sessions),
            facts: facts(),
            entryIndex,
          }),
          messages: convo,
          tools: [WEB_SEARCH_TOOL],
        };
        let out: string;
        try {
          const r = await callClaudeStream(request, feed);
          out = r.text;
          if (!out) throw new Error("empty-stream"); // e.g. paused on a search turn — the buffered path resumes it
        } catch {
          if (box.stream) {
            box.stream.cancel();
            box.stream = null;
            box.spokenUpto = 0;
            box.streamedSay = "";
          }
          out = await callClaude(request);
        }
        const obj = parseAssistantReply(out);
        if (obj) {
          over = obj.end;
          const life = obj.domain === "life";
          sayText = String(obj.say || "").slice(0, obj.mode === "tutor" ? 2000 : life ? 900 : 600);
          if (!life && obj.mode === "tutor" && obj.topic && String(obj.topic).trim()) {
            recordTutorAsk(String(obj.topic), text);
          } else {
            tutorThreadRef.current = null; // thread over — the next explanation starts a fresh note
          }
          // A visual may be offered in the learning domain only inside tutor mode; freely in life.
          if (obj.offer_visual === true && (life || obj.mode === "tutor")) {
            visual.setOffer({
              domain: life ? "life" : "learning",
              topic: String(obj.topic || text).slice(0, 80),
              context: sayText,
            });
          } else {
            visual.setOffer(null);
          }
          if (obj.mode !== "tutor") {
            const { steps, errors } = parseActions(obj);
            if (steps.length || errors.length) {
              const ex = await runActions(steps, { text, life });
              chainConf = confirmChain(ex.results, [...ex.failures, ...errors]);
              if (ex.results.length) saved = ex.results.join(", ");
            }
          }
        }
      } catch (e) {
        setNote("err: " + (e instanceof Error ? e.message : String(e)));
      }

      setThinking(false);
      if (!sayText && !chainConf) sayText = "Say that once more?";
      if (chainConf) sayText = (sayText ? sayText + " " : "") + chainConf;
      const reply: ChatMessage = { role: "assistant", content: sayText };
      setMsgs([...convo, reply].slice(-10));
      setSay(sayText);
      if (saved && !orbClean) setNote(saved); // clean mode: filing lives in her voice, not on screen

      const s = box.stream;
      if (s && s.active) {
        // Streamed: flush whatever of "say" hasn't been spoken yet, then close the stream.
        const rest = box.streamedSay.slice(box.spokenUpto) + (chainConf ? " " + chainConf : "");
        if (rest.trim()) s.push(rest);
        streamDone.cb = over ? () => {} : () => void speech.start();
        s.end();
        if (streamDone.fired && !over) void speech.start();
      } else if (over) {
        speak(sayText, voiceURI); // model-signalled closure: sign-off spoken once, mic stays closed
      } else {
        speakThen(sayText, voiceURI, () => void speech.start());
        if (bargeInOn) void speech.start();
      }
    },
    [
      speech,
      msgs,
      voiceURI,
      bargeInOn,
      archive.allEntries,
      userName,
      items,
      books,
      sessions,
      facts,
      recordTutorAsk,
      visual,
      runActions,
      orbClean,
    ],
  );

  // --- commands ------------------------------------------------------------------------
  const handleCommand = useCallback(
    (raw: string) => {
      const t = raw.trim().toLowerCase();
      if (!t) return;

      // End of the loop — commands and natural closers alike: one sign-off, mic stays closed.
      if (isCloser(t)) {
        speech.stop();
        speak(SIGN_OFFS[Math.floor(Math.random() * SIGN_OFFS.length)], voiceURI);
        return;
      }
      // A visual was offered: a yes draws it, anything else withdraws the offer.
      const offer = visual.takeOffer();
      if (offer && isAffirmative(t)) {
        void visual.draw(offer);
        return;
      }
      // A snapped photo is waiting: this utterance is its question.
      if (vision.consumePendingWith(raw.trim())) return;

      const scoutMatch = raw
        .trim()
        .match(
          /^(?:research|find (?:me )?(?:information|info|sources) on|look up sources (?:on|for))[\s:,]+(.+)/i,
        );
      if (scoutMatch) {
        speech.stop();
        setThinking(true);
        void scout.scout(scoutMatch[1], { quiet: true }).then((r) => {
          setThinking(false);
          voice.showSay(r.spoken);
          voice.speakThenListen(r.spoken);
        });
        return;
      }
      const askMatch = raw.trim().match(/^(?:hint[:,]?|check my notes(?: for)?)[\s:,]+(.+)/i);
      if (askMatch) {
        speech.stop();
        setThinking(true);
        void hints.askMaterial(askMatch[1]).then((res) => {
          setThinking(false);
          if (!res) return;
          voice.showSay(res.text);
          voice.speakThenListen(res.text);
        });
        return;
      }

      const has = (...ws: string[]) => ws.some((w) => t.includes(w));
      const short = t.length <= 28;
      if (short && has("start a timer", "start timer", "pomodoro")) {
        return route("focus", `Focus started. ${focus.focusMins} minutes.`, { start: true });
      }
      if (short && has("focus", "timer")) return route("focus", "Your timer.");
      if (short && has("rebuild")) return route("rebuild", "Pick a note to rebuild.");
      if (short && has("debrief", "officer")) return route("debrief", "Go ahead. I'm listening.");
      if (short && has("book")) return route("books", "Your shelf.");
      if (short && has("map")) return route("map", "Your map.");
      if (short && has("library", "archive", "my notes")) return route("library", "Your library.");
      if (short && has("review", "blurt", "due")) return route("review", "Here's what's due.");
      if (short && has("progress", "stats", "streak")) return route("stats", "Your progress.");

      if (/^(dump|note|capture|remember)\b/.test(t)) {
        const cleaned = raw
          .trim()
          .replace(/^(dump|note|capture|remember)( that| this|:)?\s*/i, "")
          .trim();
        if (cleaned.length > 3) {
          persist([newRawItem(cleaned), ...items]);
          if (!orbClean) setNote("saved to your inbox — rebuild it later to make it yours");
          speech.stop();
          voice.speakThenListen("Saved. Anything else?");
          return;
        }
        return route("dump", "Capture is open.");
      }
      void assistantTurn(raw.trim());
    },
    [
      speech,
      voiceURI,
      visual,
      vision,
      scout,
      hints,
      voice,
      route,
      focus.focusMins,
      persist,
      items,
      orbClean,
      assistantTurn,
    ],
  );
  useEffect(() => {
    handlerRef.current = handleCommand;
  }, [handleCommand]);

  // --- proactive flags & the daily brief ---------------------------------------------------
  const flags = useMemo(() => computeFlags({ items, books, exams }), [items, books, exams]);
  const flagLogRef = useRef<FlagLog | null>(null);
  const flagLog = useCallback(
    (): FlagLog =>
      (flagLogRef.current ??= {
        spokenDay: "",
        history: {},
        ...readJSON<Partial<FlagLog>>(STORAGE_KEYS.flagLog, {}),
      }),
    [],
  );
  const markFlagSpoken = useCallback(
    (id: string) => {
      const today = dayKey(Date.now());
      flagLogRef.current = { spokenDay: today, history: { ...flagLog().history, [id]: today } };
      writeJSON(STORAGE_KEYS.flagLog, flagLogRef.current);
    },
    [flagLog],
  );

  const dayAction = useMemo(
    () => computeDayAction(review.dueNow, items, review.examDaysOf),
    [review.dueNow, items, review.examDaysOf],
  );

  /** Tap the orb: stop if listening, otherwise greet (with the once-a-day brief) and listen. */
  const tap = useCallback(() => {
    if (speech.listening) {
      if (!passiveRef.current) {
        speech.stop();
        return;
      }
      setPassive(false); // tap during ambient listening → go active
      speech.stop();
    }
    // The first tap of the day delivers the morning brief and doubles as the iOS TTS-permission gesture.
    const today = dayKey(Date.now());
    let brief: string | null = null;
    if (readString(STORAGE_KEYS.lastBrief) !== today) {
      brief = composeBrief(userName, review.dueNow, items, dayAction);
      writeString(STORAGE_KEYS.lastBrief, today);
    }
    const flag = pickSpokenFlag(flags, flagLog(), today);
    const g =
      (brief || greeting(userName, review.dueNow.length)) +
      (flag ? ` One thing I noticed: ${flag.text}.` : "");
    if (flag) markFlagSpoken(flag.id);
    if (!orbClean && (brief || flag)) setSay(g);
    if (!speech.supported) {
      speak(g, voiceURI);
      return;
    }
    speakThen(g, voiceURI, () => void speech.start());
  }, [
    speech,
    setPassive,
    userName,
    review.dueNow,
    items,
    dayAction,
    flags,
    flagLog,
    markFlagSpoken,
    orbClean,
    voiceURI,
  ]);

  // --- ambient (wake-word) mode ----------------------------------------------------------------
  // Recognition runs continuously listening only for the name. iOS drops sessions
  // periodically, so this is a self-healing loop with exponential backoff.
  const [appVisible, setAppVisible] = useState(
    typeof document === "undefined" || document.visibilityState === "visible",
  );
  useEffect(() => {
    const onVis = () => setAppVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);
  const ambientWanted = wakeWord && open && appVisible;
  const ambientStartedAtRef = useRef(0);
  useEffect(() => {
    if (!ambientWanted) {
      if (passiveRef.current) {
        setPassive(false);
        speech.stop();
      }
      ambientRetryRef.current = 0;
      return;
    }
    if (
      thinking ||
      speaking ||
      speech.listening ||
      !speech.supported ||
      speech.micError === "blocked"
    )
      return;
    if (
      ambientStartedAtRef.current &&
      Date.now() - ambientStartedAtRef.current > AMBIENT_HEALTHY_MS
    ) {
      ambientRetryRef.current = 0;
    }
    const delay = Math.min(800 * 2 ** ambientRetryRef.current, AMBIENT_MAX_BACKOFF_MS);
    let cancelled = false;
    const t = setTimeout(() => {
      if (cancelled || document.visibilityState !== "visible") return;
      ambientRetryRef.current += 1;
      ambientStartedAtRef.current = Date.now();
      setPassive(true);
      void speech.start();
    }, delay);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
    // speech.start/stop are stable; re-run on the observable state only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ambientWanted, thinking, speaking, speech.listening, speech.supported, speech.micError]);

  // Stay awake while ambient is wanted; release otherwise.
  useEffect(() => {
    if (!isNativePlatform()) return;
    NativeSpeech.setIdleTimerDisabled({ disabled: !!ambientWanted }).catch(() => {});
    return () => {
      NativeSpeech.setIdleTimerDisabled({ disabled: false }).catch(() => {});
    };
  }, [ambientWanted]);

  // Backgrounding mid-session: stop passive immediately (the loop restarts it on return).
  useEffect(() => {
    if (!appVisible && passiveRef.current) {
      setPassive(false);
      speechRef.current?.stop();
    }
  }, [appVisible, setPassive]);

  return {
    open,
    reopen,
    diveIn,
    tap,
    route,
    thinking,
    note,
    say,
    diag,
    speech,
    ambientOn: ambientWanted,
    ambientListening: speech.listening && passive,
    flags,
    dayAction,
    vision,
    visual,
  };
}
