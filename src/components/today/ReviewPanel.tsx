import { useState } from "react";

import { SECTION_IDS, type Navigation } from "@/app/useNavigation";
import { gradeDays, openGapCount } from "@/engine/scheduler";
import type { Review } from "@/features/review/useReview";
import { daysUntil } from "@/lib/dates";
import { C, mono } from "@/theme";
import type { Exam, Reviewable } from "@/types";

import { Eyebrow, MicButton } from "../ui/atoms";
import {
  card,
  chip,
  chipSolid,
  chipTint,
  ghost,
  hintLabel,
  outline,
  panel,
  quote,
  solid,
  textarea,
} from "../ui/styles";

interface Props {
  review: Review;
  exams: Exam[];
  nav: Navigation;
}

/** The review queue (repair first, then recall), the exams list, and the review in progress. */
export function ReviewPanel({ review, exams, nav }: Props) {
  return (
    <section id={SECTION_IDS.review} style={{ order: 1 }}>
      {review.active ? (
        <ActiveReview review={review} />
      ) : (
        <Queue review={review} exams={exams} nav={nav} />
      )}
    </section>
  );
}

function Queue({ review, exams, nav }: Props) {
  const [examsOpen, setExamsOpen] = useState(false);
  const { dueNow, reviewables, dueRepair, dueRecall, scheduled, examDaysOf } = review;

  const examTag = (r: Reviewable) => {
    const d = examDaysOf(r);
    return d !== null ? ` · exam in ${d}d` : "";
  };

  return (
    <>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 8,
        }}
      >
        <Eyebrow color={dueNow.length ? C.accent : C.inkSoft}>
          {dueNow.length
            ? `Review — ${dueNow.length} due today`
            : "Review — nothing due, you're clear"}
        </Eyebrow>
        <div style={{ display: "flex", gap: 6 }}>
          {reviewables.length >= 2 && (
            <button
              type="button"
              onClick={review.drillMe}
              style={{ ...chipSolid(9, "6px 12px"), borderRadius: 999 }}
            >
              ⚡ mixed drill
            </button>
          )}
          <button
            type="button"
            onClick={() => setExamsOpen((o) => !o)}
            style={chip({
              color: examsOpen ? C.accent : C.line,
              fg: examsOpen ? C.accent : C.inkSoft,
              size: 9,
              padding: "6px 12px",
              radius: 999,
            })}
          >
            exams {exams.length ? `(${exams.length})` : ""}
          </button>
        </div>
      </div>

      {examsOpen && (
        <ExamsPanel exams={exams} onAdd={review.addExam} onRemove={review.removeExam} />
      )}

      {reviewables.length === 0 && (
        <p style={{ color: C.inkSoft, fontSize: 14 }}>
          Save some notes or chapter recaps first — they&apos;ll show up here on a spaced schedule:
          1 → 2 → 4 → 7 → 14 → 30 → 60 days.
        </p>
      )}

      {dueRepair.length > 0 && (
        <div style={{ ...mono, fontSize: 11, color: C.rec, margin: "4px 0 8px" }}>
          repair — blurt first as a pretest, then study your gaps, then blurt again
        </div>
      )}
      {dueRepair.map((r) => (
        <div key={r.key} style={{ ...card, borderLeft: `4px solid ${C.rec}`, marginBottom: 8 }}>
          <div style={{ fontSize: 14, fontWeight: 600 }}>{r.title}</div>
          <div style={{ ...mono, fontSize: 11, color: C.rec, marginTop: 2 }}>
            {openGapCount(r)} gap{openGapCount(r) > 1 ? "s" : ""} open{examTag(r)}
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
            <button type="button" onClick={() => review.begin(r)} style={chipSolid(10, "6px 12px")}>
              Blurt it
            </button>
            <button
              type="button"
              onClick={() => nav.openInLibrary(r.key)}
              style={chip({ color: C.rec })}
            >
              open gaps →
            </button>
            <button
              type="button"
              onClick={() => review.quizMe(r)}
              style={chip({ color: C.line, fg: C.inkSoft })}
            >
              Quiz me
            </button>
          </div>
        </div>
      ))}

      {dueRecall.length > 0 && dueRepair.length > 0 && (
        <div style={{ ...mono, fontSize: 11, color: C.inkSoft, margin: "14px 0 8px" }}>
          recall — you know these, prove it
        </div>
      )}
      {dueRecall.map((r) => (
        <div
          key={r.key}
          style={{
            ...card,
            borderLeft: `4px solid ${r.kind === "book" ? C.ok : r.kind === "decision" ? C.ink : r.kind === "card" ? C.link : C.accent}`,
            marginBottom: 8,
          }}
        >
          <div style={{ fontSize: 14, fontWeight: 600 }}>{r.title}</div>
          <div style={{ ...mono, fontSize: 11, color: C.inkSoft, marginTop: 2 }}>
            {r.kind === "decision"
              ? "decision — time to face what happened"
              : (r.kind === "card"
                  ? "card"
                  : r.sr.idx < 0
                    ? "first review"
                    : `review ${r.sr.idx + 2}`) + examTag(r)}
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => review.begin(r)}
              style={{
                ...chipSolid(10, "6px 12px"),
                background: r.kind === "decision" ? C.ink : C.accent,
                color: r.kind === "decision" ? C.bg : C.onAccent,
              }}
            >
              {r.kind === "decision" ? "Resolve it" : r.kind === "card" ? "Answer it" : "Blurt it"}
            </button>
            {r.kind !== "decision" && r.kind !== "card" && (
              <>
                <button type="button" onClick={() => review.quizMe(r)} style={chipTint()}>
                  Quiz me
                </button>
                <button
                  type="button"
                  onClick={() => review.feynmanMe(r)}
                  style={chip({ color: C.ink })}
                >
                  Feynman it
                </button>
              </>
            )}
          </div>
        </div>
      ))}

      {reviewables.length > 0 && dueNow.length < reviewables.length && (
        <div style={{ marginTop: 18 }}>
          <Eyebrow>Scheduled — coming back later</Eyebrow>
          {scheduled.map(({ r, days }) => (
            <div
              key={r.key}
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 10,
                padding: "7px 2px",
                borderBottom: `1px dashed ${C.line}`,
                fontSize: 13,
                color: C.inkSoft,
              }}
            >
              <span>{r.title}</span>
              <span style={{ ...mono, fontSize: 11, flexShrink: 0 }}>{days}d</span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

interface ExamsProps {
  exams: Exam[];
  onAdd: (name: string, date: string) => void;
  onRemove: (id: number) => void;
}

function ExamsPanel({ exams, onAdd, onRemove }: ExamsProps) {
  const [name, setName] = useState("");
  const [date, setDate] = useState("");
  const submit = () => {
    if (!name.trim() || !date) return;
    onAdd(name, date);
    setName("");
    setDate("");
  };
  return (
    <div style={{ ...panel, margin: "8px 0 12px" }}>
      <Eyebrow>Exams — reviews for the nearest exam jump the queue</Eyebrow>
      {exams.map((ex) => (
        <div
          key={ex.id}
          style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4, fontSize: 13 }}
        >
          <span style={{ flex: 1 }}>{ex.name}</span>
          <span style={{ ...mono, fontSize: 11, color: C.inkSoft }}>
            {ex.date ? Math.max(0, daysUntil(ex.date)) + "d" : ""}
          </span>
          <button type="button" onClick={() => onRemove(ex.id)} style={ghost(8)}>
            remove
          </button>
        </div>
      ))}
      <div style={{ display: "flex", gap: 6, marginTop: 6, flexWrap: "wrap" }}>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Module / exam name"
          aria-label="Exam name"
          style={{
            flex: 1,
            minWidth: 140,
            border: `1px solid ${C.line}`,
            borderRadius: 6,
            padding: "7px 10px",
            fontSize: 13,
            background: C.bg,
            color: C.ink,
          }}
        />
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          aria-label="Exam date"
          style={{
            border: `1px solid ${C.line}`,
            borderRadius: 6,
            padding: "7px 10px",
            fontSize: 13,
            background: C.bg,
            color: C.ink,
          }}
        />
        <button type="button" onClick={submit} style={chipSolid(9, "7px 14px")}>
          add
        </button>
      </div>
    </div>
  );
}

function ActiveReview({ review }: { review: Review }) {
  const r = review.active!;
  const isDecision = r.kind === "decision";
  const isCard = r.kind === "card";
  return (
    <>
      <Eyebrow color={C.accent}>
        {isDecision
          ? "Resolve — what actually happened? Write it before looking at what you expected."
          : isCard
            ? "Card — answer from memory, then check."
            : "Blurt — write everything you remember. No peeking."}
      </Eyebrow>
      <div style={{ ...mono, fontSize: 11, color: C.inkSoft, marginBottom: 12 }}>{r.title}</div>
      <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
        <textarea
          value={review.draft + (review.speech.interim ? " " + review.speech.interim : "")}
          onChange={(e) => review.setDraft(e.target.value)}
          placeholder="Everything you know about it — facts, logic, examples. Type or dictate. Messy is fine."
          aria-label="Your recall"
          rows={8}
          style={{ ...textarea, border: `1px solid ${review.speech.listening ? C.rec : C.line}` }}
        />
        <MicButton
          listening={review.speech.listening}
          supported={review.speech.supported}
          onClick={review.speech.toggle}
          size={52}
        />
      </div>

      {!review.revealed && isDecision ? (
        <button
          type="button"
          onClick={() => review.reveal(null)}
          style={{ ...solid(C.ink, C.bg, "10px 18px"), marginTop: 12 }}
        >
          Done — show what past-me expected
        </button>
      ) : !review.revealed ? (
        <div style={{ marginTop: 12 }}>
          <div
            style={{
              display: "flex",
              gap: 8,
              alignItems: "center",
              flexWrap: "wrap",
              marginBottom: 12,
            }}
          >
            <button
              type="button"
              onClick={() => void review.materialHint()}
              disabled={review.hintBusy}
              style={{
                ...chip({ color: C.line, fg: C.inkSoft, padding: "8px 12px", radius: 8 }),
                cursor: review.hintBusy ? "wait" : "pointer",
              }}
            >
              {review.hintBusy ? "finding…" : "hint from my material"}
            </button>
            {review.hintCount > 0 && (
              <span style={{ ...mono, fontSize: 11, color: C.inkSoft }}>
                hints used: {review.hintCount} — recorded with this review
              </span>
            )}
          </div>
          {review.hint && (
            <div style={{ ...quote, marginBottom: 12 }}>
              {review.hint}
              <div style={hintLabel}>quoted from your own material — never an answer</div>
            </div>
          )}
          <div style={{ ...mono, fontSize: 11, color: C.inkSoft, marginBottom: 8 }}>
            before you look — call it:
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => review.reveal(true)}
              style={solid(C.ink, C.bg, "10px 18px")}
            >
              I&apos;ve got this — show the original
            </button>
            <button type="button" onClick={() => review.reveal(false)} style={outline()}>
              I probably struggled — show it
            </button>
          </div>
        </div>
      ) : (
        <>
          <div
            style={{
              marginTop: 14,
              background: C.accentSoft,
              border: `1px solid ${C.accent}`,
              borderRadius: 8,
              padding: 14,
            }}
          >
            <Eyebrow color={C.accent}>
              {isCard ? "The answer — compare honestly" : "Original — compare honestly"}
            </Eyebrow>
            <div style={{ fontSize: 14, whiteSpace: "pre-wrap" }}>{r.source}</div>
            {r.kind === "note" && r.item.sources && r.item.sources.length > 0 && (
              <div style={{ marginTop: 10 }}>
                <button
                  type="button"
                  onClick={() => review.setSourcesOpen(!review.sourcesOpen)}
                  style={chip({ color: C.accent, size: 9, padding: "5px 10px", radius: 5 })}
                >
                  {review.sourcesOpen
                    ? "▾ hide course material"
                    : "▸ check against course material"}
                </button>
                {review.sourcesOpen && (
                  <div
                    style={{
                      fontSize: 13,
                      color: C.inkSoft,
                      whiteSpace: "pre-wrap",
                      marginTop: 8,
                      maxHeight: 220,
                      overflowY: "auto",
                      borderLeft: `2px solid ${C.line}`,
                      paddingLeft: 10,
                    }}
                  >
                    {r.item.sources
                      .map((x) => x.text)
                      .join("\n\n")
                      .slice(0, 4000)}
                  </div>
                )}
              </div>
            )}
          </div>
          {isDecision ? (
            <>
              <div style={{ ...mono, fontSize: 11, color: C.inkSoft, marginTop: 12 }}>
                honest verdict on past-you&apos;s judgment:
              </div>
              <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  onClick={() => review.resolveDecision(r, "called")}
                  style={{ ...solid(C.ok, C.onOk, "10px 14px"), fontSize: 13 }}
                >
                  Called it
                </button>
                <button
                  type="button"
                  onClick={() => review.resolveDecision(r, "partly")}
                  style={{ ...outline(C.ink, "10px 14px"), fontSize: 13 }}
                >
                  Partly right
                </button>
                <button
                  type="button"
                  onClick={() => review.resolveDecision(r, "missed")}
                  style={{ ...solid(C.rec, "#fff", "10px 14px"), fontSize: 13 }}
                >
                  Missed it
                </button>
              </div>
            </>
          ) : (
            <>
              <div style={{ ...mono, fontSize: 11, color: C.inkSoft, marginTop: 12 }}>
                how did the recall actually feel?
              </div>
              <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  onClick={() => review.grade(r, "again")}
                  style={{ ...solid(C.rec, "#fff", "10px 14px"), fontSize: 13 }}
                >
                  Again — tomorrow
                </button>
                <button
                  type="button"
                  onClick={() => review.grade(r, "hard")}
                  style={{ ...outline(C.ink, "10px 14px"), fontSize: 13 }}
                >
                  Hard — {gradeDays(r, "hard").days}d
                </button>
                <button
                  type="button"
                  onClick={() => review.grade(r, "good")}
                  style={{ ...solid(C.ok, C.onOk, "10px 14px"), fontSize: 13 }}
                >
                  Good — {gradeDays(r, "good").days}d
                </button>
                <button
                  type="button"
                  onClick={() => review.grade(r, "easy")}
                  style={{ ...solid(C.accent, C.onAccent, "10px 14px"), fontSize: 13 }}
                >
                  Easy — {gradeDays(r, "easy").days}d
                </button>
              </div>
            </>
          )}
        </>
      )}
      <button
        type="button"
        onClick={review.cancel}
        style={{ ...ghost(10), marginTop: 10, padding: 0 }}
      >
        cancel
      </button>
    </>
  );
}
