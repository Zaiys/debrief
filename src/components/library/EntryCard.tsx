import { useState } from "react";

import type { Coach } from "@/features/coach/useCoach";
import type { Archive } from "@/features/library/useArchive";
import type { Gaps } from "@/features/library/useGaps";
import type { SourcesAndCards } from "@/features/library/useSourcesAndCards";
import { researchLinksFor } from "@/features/notes/items";
import type { ResearchScout } from "@/features/research/useResearchScout";
import { topicOf } from "@/lib/keys";
import type { CheckpointMode } from "@/store/useDebriefStore";
import { C, mono } from "@/theme";
import type { Entry, Exam, Item } from "@/types";

import { chip, chipSolid, chipTint, ghost } from "../ui/styles";
import {
  CardsSection,
  GapsSection,
  HistorySection,
  LinksSection,
  SourcesSection,
} from "./EntrySections";
import { HarvestPanel } from "./HarvestPanel";

export interface EntryCardProps {
  entry: Entry;
  open: boolean;
  onToggle: () => void;
  onOpen: (key: string) => void;
  items: Item[];
  exams: Exam[];
  archive: Archive;
  gaps: Gaps;
  cards: SourcesAndCards;
  coach: Coach;
  scout: ResearchScout;
  checkpointMode: CheckpointMode;
  onRebuild: (id: number) => void;
  onDebrief: (item: Item) => void;
  onDebriefChapter: (entry: Extract<Entry, { kind: "book" }>) => void;
}

const kindColor = (e: Entry) => (e.kind === "book" ? C.ok : e.kind === "chat" ? C.ink : C.accent);

/** One archive entry: collapsed header, or the full record with its sections when open. */
export function EntryCard(props: EntryCardProps) {
  const {
    entry: e,
    open,
    onToggle,
    onOpen,
    items,
    exams,
    archive,
    gaps,
    cards,
    coach,
    scout,
    checkpointMode,
  } = props;
  const linkCount = archive.linkedKeysOf(e.key).length;
  return (
    <div
      style={{
        background: C.card,
        border: `1px solid ${C.line}`,
        borderLeft: `4px solid ${kindColor(e)}`,
        borderRadius: 8,
        marginBottom: 8,
      }}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        style={{
          display: "block",
          width: "100%",
          textAlign: "left",
          background: "transparent",
          border: "none",
          padding: "11px 14px",
          cursor: "pointer",
          color: C.ink,
        }}
      >
        <span style={{ ...mono, fontSize: 11, color: C.inkSoft, marginRight: 8 }}>{e.kind}</span>
        <span style={{ fontSize: 14, fontWeight: 600 }}>{e.title}</span>
        {e.kind === "note" && e.item.taught && <Tag color={C.rec}>taught by AI</Tag>}
        {e.kind === "note" && e.item.visual && <Tag color={C.rec}>diagram shown</Tag>}
        {e.kind === "note" && e.item.researchMap && <Tag color={C.accent}>research map</Tag>}
        {linkCount > 0 && <Tag color={C.accent}>⇄ {linkCount}</Tag>}
      </button>

      {open && (
        <div style={{ padding: "0 14px 12px" }}>
          {e.kind === "note" && e.item.checkpointPending && (
            <div
              style={{
                display: "flex",
                gap: 8,
                alignItems: "center",
                flexWrap: "wrap",
                background: C.accentSoft,
                border: `1px solid ${C.accent}`,
                borderRadius: 8,
                padding: "10px 12px",
                marginBottom: 10,
              }}
            >
              <span style={{ fontSize: 13, flex: 1, minWidth: 180 }}>
                Checkpoint — you added source material. Drill it before moving on?
              </span>
              <button
                type="button"
                onClick={() => coach.checkpointDrill(e.key)}
                style={chipSolid(9, "7px 14px")}
              >
                take the 3-question drill
              </button>
              {checkpointMode === "optional" && (
                <button
                  type="button"
                  onClick={() => coach.dismissCheckpoint(e.key)}
                  style={ghost(9)}
                >
                  skip
                </button>
              )}
            </div>
          )}
          {e.kind === "note" && e.item.taught && (
            <Notice color={C.rec}>
              taught by AI — verify against a real source, then rebuild from memory
            </Notice>
          )}
          {e.kind === "note" && e.item.visual && (
            <Notice color={C.rec}>
              she showed you a diagram — REDRAW it from memory when you rebuild
            </Notice>
          )}
          {e.kind === "note" && e.item.researchMap && (
            <Notice color={C.accent}>research map — read the sources, then rebuild</Notice>
          )}

          <Body entry={e} />

          <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
            {e.kind === "note" && (
              <>
                <button
                  type="button"
                  onClick={() => props.onRebuild(e.item.id)}
                  style={chip({ color: C.ink })}
                >
                  Rebuild
                </button>
                {researchLinksFor(topicOf(e.item.text).slice(0, 90)).map(([label, url]) => (
                  <a
                    key={label}
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    style={{ ...chip({ color: C.line, fg: C.inkSoft }), textDecoration: "none" }}
                  >
                    {label}
                  </a>
                ))}
                <button type="button" onClick={() => props.onDebrief(e.item)} style={chipTint()}>
                  Debrief me on this
                </button>
                {e.item.status === "raw" && (
                  <button
                    type="button"
                    onClick={() => void scout.scoutFromLibrary(topicOf(e.item.text))}
                    disabled={scout.busy}
                    style={{
                      ...chip({ color: C.line, fg: C.inkSoft }),
                      cursor: scout.busy ? "wait" : "pointer",
                    }}
                  >
                    {scout.busy ? "scouting…" : "✦ research map"}
                  </button>
                )}
              </>
            )}
            {e.kind === "book" && (
              <button type="button" onClick={() => props.onDebriefChapter(e)} style={chipTint()}>
                Debrief me on this
              </button>
            )}
            {e.kind === "chat" && (
              <>
                <button
                  type="button"
                  onClick={() => coach.loadSession(e.session)}
                  style={chipTint()}
                >
                  Continue this chat
                </button>
                <button
                  type="button"
                  onClick={() => cards.toggleHarvest(e.session)}
                  style={chip({
                    color: cards.harvestFor === e.session.id ? C.accent : C.line,
                    bg: cards.harvestFor === e.session.id ? C.accentSoft : "transparent",
                    fg: cards.harvestFor === e.session.id ? C.accent : C.inkSoft,
                  })}
                >
                  harvest cards
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => archive.deleteEntry(e)}
              style={chip({ color: C.rec })}
            >
              Delete
            </button>
          </div>
          {e.kind === "chat" && cards.harvestFor === e.session.id && (
            <HarvestPanel session={e.session} items={items} cards={cards} />
          )}

          {e.kind === "note" && (
            <NoteMeta item={e.item} entryKey={e.key} exams={exams} archive={archive} />
          )}
          {e.kind === "note" && <SourcesSection item={e.item} cards={cards} />}
          {e.kind === "note" && <CardsSection item={e.item} cards={cards} />}
          {(e.kind === "note" || e.kind === "book") && (
            <GapsSection entry={e} archive={archive} gaps={gaps} />
          )}
          {(e.kind === "note" || e.kind === "book") && (
            <HistorySection entry={e} items={items} archive={archive} coach={coach} cards={cards} />
          )}
          <LinksSection entry={e} archive={archive} onOpen={onOpen} />
        </div>
      )}
    </div>
  );
}

function Tag({ color, children }: { color: string; children: React.ReactNode }) {
  return <span style={{ ...mono, fontSize: 11, color, marginLeft: 8 }}>{children}</span>;
}

function Notice({ color, children }: { color: string; children: React.ReactNode }) {
  return <div style={{ ...mono, fontSize: 11, color, marginBottom: 8 }}>{children}</div>;
}

function Body({ entry: e }: { entry: Entry }) {
  const style = {
    fontSize: 14,
    whiteSpace: "pre-wrap",
    color: C.ink,
    maxHeight: 260,
    overflowY: "auto",
  } as const;
  if (e.kind === "note" && e.item.researchMap) {
    return (
      <div style={style}>
        {e.body.split("\n").map((ln, li) =>
          /^https?:\/\//.test(ln.trim()) ? (
            <a
              key={li}
              href={ln.trim()}
              target="_blank"
              rel="noreferrer"
              style={{
                display: "block",
                color: C.accent,
                fontSize: 13,
                textDecoration: "none",
                wordBreak: "break-all",
              }}
            >
              {ln.trim()}
            </a>
          ) : (
            <div key={li}>{ln || " "}</div>
          ),
        )}
      </div>
    );
  }
  return <div style={style}>{e.body}</div>;
}

interface NoteMetaProps {
  item: Item;
  entryKey: string;
  exams: Exam[];
  archive: Pick<Archive, "noteTopics" | "setNoteTopic" | "setNoteExam">;
}

/** Topic (commits on blur/Enter so the note doesn't jump groups mid-typing) and exam assignment. */
function NoteMeta({ item, exams, archive }: NoteMetaProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = (v: string) => {
    archive.setNoteTopic(item, v);
    setDraft(null);
  };
  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 10 }}>
        <span style={{ ...mono, fontSize: 11, color: C.inkSoft }}>topic:</span>
        <input
          list="debrief-topics"
          value={draft ?? item.topic ?? ""}
          onFocus={() => setDraft(item.topic || "")}
          onChange={(ev) => setDraft(ev.target.value)}
          onBlur={(ev) => commit(ev.target.value)}
          onKeyDown={(ev) => {
            if (ev.key === "Enter") {
              commit(ev.currentTarget.value);
              ev.currentTarget.blur();
            }
          }}
          placeholder="e.g. Crime Science — Enter to save"
          aria-label="Topic"
          style={{
            ...mono,
            fontSize: 11,
            padding: "5px 8px",
            border: `1px solid ${C.line}`,
            borderRadius: 6,
            background: C.bg,
            color: C.ink,
            width: 200,
          }}
        />
        <datalist id="debrief-topics">
          {archive.noteTopics.map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>
      </div>
      {exams.length > 0 && (
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 10 }}>
          <span style={{ ...mono, fontSize: 11, color: C.inkSoft }}>exam:</span>
          <select
            value={item.examId || ""}
            onChange={(ev) =>
              archive.setNoteExam(item, ev.target.value ? Number(ev.target.value) : null)
            }
            aria-label="Exam"
            style={{
              ...mono,
              fontSize: 11,
              padding: "5px 8px",
              border: `1px solid ${C.line}`,
              borderRadius: 6,
              background: C.bg,
              color: C.ink,
            }}
          >
            <option value="">none</option>
            {exams.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.name}
              </option>
            ))}
          </select>
        </div>
      )}
    </>
  );
}
