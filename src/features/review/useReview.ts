import { useCallback, useMemo, useState } from "react";

import { computeReviewables, gradeDays, openGapCount, weaknessScore } from "@/engine/scheduler";
import { DAY } from "@/lib/dates";
import { noteKey } from "@/lib/keys";
import { useSpeech } from "@/speech";
import type { DebriefStore } from "@/store/useDebriefStore";
import type { Exam, Grade, ReviewRecord, Reviewable, Verdict } from "@/types";

import type { Coach } from "../coach/useCoach";
import { pastAskedIn } from "../coach/context";
import { drillSeed, feynmanSeed, quizSeed } from "../coach/seeds";
import type { HintResult } from "../hints/useMaterialHints";

interface Args {
  store: DebriefStore;
  coach: Pick<Coach, "beginSession" | "memoryFor">;
  fetchHint: (question: string, keys: string[]) => Promise<HintResult>;
  /** Current time from the app clock; due-ness is computed against it. */
  now: number;
}

export type Review = ReturnType<typeof useReview>;

const DRILL_SIZE = 5;

/**
 * The review queue and the review in progress: what is due, in what order,
 * grading, exam pressure, and the quiz / Feynman / drill launchers.
 */
export function useReview({ store, coach, fetchHint, now }: Args) {
  const { items, books, sessions, exams, persist, persistBooks, persistExams } = store;

  const reviewables = useMemo(() => computeReviewables(items, books), [items, books]);
  const dueNow = useMemo(() => reviewables.filter((r) => r.sr.due <= now), [reviewables, now]);

  // --- exams --------------------------------------------------------------------
  const examDaysOf = useCallback(
    (r: Reviewable): number | null => {
      if (r.kind !== "note" || !r.item.examId) return null;
      const ex = exams.find((x) => x.id === r.item.examId);
      if (!ex || !ex.date) return null;
      return Math.max(0, Math.ceil((new Date(ex.date).getTime() - now) / DAY));
    },
    [exams, now],
  );
  const examSortVal = useCallback(
    (r: Reviewable) => {
      const d = examDaysOf(r);
      return d === null ? 99_999 : d;
    },
    [examDaysOf],
  );
  const addExam = useCallback(
    (name: string, date: string) => {
      const n = name.trim();
      if (!n || !date) return;
      const exam: Exam = { id: Date.now(), name: n.slice(0, 50), date };
      persistExams([...exams, exam]);
    },
    [exams, persistExams],
  );
  const removeExam = useCallback(
    (id: number) => {
      persistExams(exams.filter((x) => x.id !== id));
      persist(items.map((i) => (i.examId === id ? { ...i, examId: null } : i)));
    },
    [exams, items, persist, persistExams],
  );

  // --- queue ordering: nearest exam first, then weakest ----------------------------
  const byUrgency = useCallback(
    (a: Reviewable, b: Reviewable) =>
      examSortVal(a) - examSortVal(b) || weaknessScore(b) - weaknessScore(a),
    [examSortVal],
  );
  /** Due with open gaps: blurt as a pretest, study the gaps, blurt again. */
  const dueRepair = useMemo(
    () => dueNow.filter((r) => openGapCount(r) > 0).sort(byUrgency),
    [dueNow, byUrgency],
  );
  /** Due and clean: prove you know it. */
  const dueRecall = useMemo(
    () => dueNow.filter((r) => openGapCount(r) === 0).sort(byUrgency),
    [dueNow, byUrgency],
  );
  /** The next five items coming back, with days until due. */
  const scheduled = useMemo(
    () =>
      reviewables
        .filter((r) => r.sr.due > now)
        .sort((a, b) => a.sr.due - b.sr.due)
        .slice(0, 5)
        .map((r) => ({ r, days: Math.max(1, Math.round((r.sr.due - now) / DAY)) })),
    [reviewables, now],
  );

  // --- the review in progress --------------------------------------------------
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [revealed, setRevealed] = useState(false);
  const [prediction, setPrediction] = useState<boolean | null>(null);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [hint, setHint] = useState("");
  const [hintBusy, setHintBusy] = useState(false);
  const [hintCount, setHintCount] = useState(0);
  const speech = useSpeech((t) => setDraft((p) => (p ? p + " " : "") + t.trim()));

  const active = reviewables.find((r) => r.key === activeKey) || null;

  const begin = useCallback((r: Reviewable) => {
    setActiveKey(r.key);
    setDraft("");
    setRevealed(false);
    setPrediction(null);
    setSourcesOpen(false);
    setHint("");
    setHintCount(0);
  }, []);

  const cancel = useCallback(() => {
    setActiveKey(null);
    setDraft("");
    setRevealed(false);
    setPrediction(null);
    setHint("");
    setHintCount(0);
  }, []);

  /** Call it before looking: the prediction is stored with the review for calibration. */
  const reveal = useCallback((pred: boolean | null) => {
    setPrediction(pred);
    setRevealed(true);
  }, []);

  const grade = useCallback(
    (r: Reviewable, g: Grade) => {
      const next = gradeDays(r, g);
      const sr = { idx: next.idx, due: Date.now() + next.days * DAY };
      const rec: ReviewRecord = {
        text: draft.trim(),
        ok: g !== "again",
        grade: g,
        pred: prediction,
        hints: hintCount,
        ts: new Date().toISOString(),
      };
      if (r.kind === "card") {
        persist(
          items.map((i) =>
            i.id === r.item.id
              ? {
                  ...i,
                  cards: (i.cards || []).map((c) =>
                    c.id === r.card.id ? { ...c, sr, reviews: [...(c.reviews || []), rec] } : c,
                  ),
                }
              : i,
          ),
        );
      } else if (r.kind === "note") {
        persist(
          items.map((i) =>
            i.id === r.item.id ? { ...i, sr, reviews: [...(i.reviews || []), rec] } : i,
          ),
        );
      } else if (r.kind === "book") {
        persistBooks(
          books.map((b) =>
            b.id === r.book.id
              ? {
                  ...b,
                  chapters: b.chapters.map((c) =>
                    c.id === r.ch.id ? { ...c, sr, reviews: [...(c.reviews || []), rec] } : c,
                  ),
                }
              : b,
          ),
        );
      }
      cancel();
    },
    [draft, prediction, hintCount, items, books, persist, persistBooks, cancel],
  );

  const resolveDecision = useCallback(
    (r: Reviewable, verdict: Verdict) => {
      if (r.kind !== "decision") return;
      persist(
        items.map((i) =>
          i.id === r.item.id && i.decision
            ? {
                ...i,
                decision: {
                  ...i.decision,
                  outcome: draft.trim(),
                  verdict,
                  resolvedAt: new Date().toISOString(),
                },
              }
            : i,
        ),
      );
      cancel();
    },
    [draft, items, persist, cancel],
  );

  /** A verbatim quote from the student's own material — never an answer. Counted with the review. */
  const materialHint = useCallback(async () => {
    if (!active || hintBusy || active.kind === "decision") return;
    setHintBusy(true);
    const key = active.kind === "card" ? noteKey(active.item.id) : active.key;
    const question =
      active.kind === "card" ? active.card.q : "Recall everything about: " + active.title;
    const res = await fetchHint(question, [key]);
    setHint(res.text);
    if (res.ok) setHintCount((c) => c + 1);
    setHintBusy(false);
  }, [active, hintBusy, fetchHint]);

  // --- launchers into the officer ---------------------------------------------------
  const quizMe = useCallback(
    (r: Reviewable) => {
      const asked = pastAskedIn(sessions.filter((x) => x.sourceKey === r.key));
      void coach.beginSession(
        { source: r.key, mode: "quiz" },
        quizSeed(r, coach.memoryFor(r.key), asked),
      );
    },
    [sessions, coach],
  );

  const feynmanMe = useCallback(
    (r: Reviewable) => {
      void coach.beginSession({ source: r.key, mode: "feynman" }, feynmanSeed(r));
    },
    [coach],
  );

  /**
   * Weakness-first mixed drill. Candidates are the due items topped up from the
   * wider pool; sampling is weighted by weakness score, and one of the three
   * weakest eligible items is always included so the drill cannot drift onto
   * strong topics only.
   */
  const drillMe = useCallback(() => {
    const due = dueNow.filter((r) => r.kind !== "decision");
    const rest = reviewables.filter(
      (r) => r.kind !== "decision" && !due.some((x) => x.key === r.key),
    );
    const candidates: Reviewable[] = [...due];
    while (candidates.length < DRILL_SIZE && rest.length) {
      candidates.push(rest.splice(Math.floor(Math.random() * rest.length), 1)[0]);
    }
    if (candidates.length < 2) return;

    const scored = candidates.map((r) => ({ r, weakness: weaknessScore(r) }));
    const byWeakness = [...scored].sort((a, b) => b.weakness - a.weakness);
    const guaranteed = byWeakness[Math.floor(Math.random() * Math.min(3, byWeakness.length))];
    const chosen = [guaranteed];
    let left = scored.filter((s) => s !== guaranteed);
    while (chosen.length < Math.min(DRILL_SIZE, scored.length) && left.length) {
      const total = left.reduce((s, x) => s + x.weakness, 0);
      let roll = Math.random() * total;
      let idx = 0;
      for (; idx < left.length - 1; idx++) {
        roll -= left[idx].weakness;
        if (roll <= 0) break;
      }
      chosen.push(left[idx]);
      left = left.filter((_, i) => i !== idx);
    }
    const pick = chosen.sort(() => Math.random() - 0.5);
    const asked = pastAskedIn(sessions.filter((x) => x.mode === "drill"));
    void coach.beginSession(
      {
        source: null,
        mode: "drill",
        title: `Mixed drill — ${pick.length} topics`,
        topics: pick.map((t) => t.r.key),
      },
      drillSeed(pick, asked),
      true,
    );
  }, [dueNow, reviewables, sessions, coach]);

  return {
    reviewables,
    dueNow,
    dueRepair,
    dueRecall,
    scheduled,
    examDaysOf,
    addExam,
    removeExam,
    active,
    draft,
    setDraft,
    revealed,
    reveal,
    prediction,
    sourcesOpen,
    setSourcesOpen,
    hint,
    hintBusy,
    hintCount,
    materialHint,
    speech,
    begin,
    cancel,
    grade,
    resolveDecision,
    quizMe,
    feynmanMe,
    drillMe,
  };
}
