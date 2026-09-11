import { useState } from "react";

import type { Coach } from "@/features/coach/useCoach";
import type { Archive } from "@/features/library/useArchive";
import type { Gaps } from "@/features/library/useGaps";
import type { SourcesAndCards } from "@/features/library/useSourcesAndCards";
import { C, mono } from "@/theme";
import type { Entry, Item } from "@/types";

import { Eyebrow, FilePicker } from "../ui/atoms";
import { chip, chipSolid, chipTint, ghost, hintLabel, quote } from "../ui/styles";
import { HarvestPanel } from "./HarvestPanel";

const sectionStyle = { marginTop: 12, borderTop: `1px dashed ${C.line}`, paddingTop: 10 } as const;
const smallInput = {
  width: "100%",
  border: `1px solid ${C.line}`,
  borderRadius: 6,
  padding: "7px 10px",
  fontSize: 13,
  background: C.bg,
  color: C.ink,
} as const;

// ---------------------------------------------------------------------------

interface SourcesProps {
  item: Item;
  cards: SourcesAndCards;
}

/** Lecture material attached to a note. The officer questions from it; it is never summarised. */
export function SourcesSection({ item, cards }: SourcesProps) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const close = () => {
    setOpen(false);
    setName("");
    setText("");
  };
  return (
    <div style={sectionStyle}>
      <Eyebrow>Sources — she questions you from these, never summarises</Eyebrow>
      {(item.sources || []).map((src, si) => (
        <div key={si} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
          <span style={{ fontSize: 13, color: C.ink, flex: 1 }}>📎 {src.name}</span>
          <span style={{ ...mono, fontSize: 11, color: C.inkSoft }}>
            {Math.round(src.text.length / 1000)}k chars
          </span>
          <button type="button" onClick={() => cards.removeSource(item, si)} style={ghost(8)}>
            remove
          </button>
        </div>
      ))}
      {open ? (
        <div style={{ marginTop: 6 }}>
          <input
            value={name}
            onChange={(ev) => setName(ev.target.value)}
            placeholder="Name (e.g. Week 4 lecture)"
            aria-label="Source name"
            style={{ ...smallInput, marginBottom: 6 }}
          />
          <textarea
            value={text}
            onChange={(ev) => setText(ev.target.value)}
            rows={4}
            placeholder="Paste lecture slides text, class notes, reading excerpts…"
            aria-label="Source text"
            style={{ ...smallInput, padding: "8px 10px" }}
          />
          <div
            style={{
              display: "flex",
              gap: 6,
              marginTop: 6,
              alignItems: "center",
              flexWrap: "wrap",
            }}
          >
            <button
              type="button"
              onClick={() => {
                if (cards.addSource(item, name, text)) close();
              }}
              style={chipSolid(9, "6px 12px")}
            >
              attach
            </button>
            <FilePicker
              accept=".txt,.md,.text,.markdown"
              onFile={(f) => {
                cards.readSourceFile(item, f);
                close();
              }}
              style={chip({ color: C.line, fg: C.inkSoft, size: 9 })}
            >
              upload .txt / .md
            </FilePicker>
            <button type="button" onClick={close} style={ghost(9)}>
              cancel
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          style={{
            ...chip({ color: C.line, fg: C.inkSoft, size: 9, padding: "5px 12px" }),
            marginTop: 2,
          }}
        >
          ＋ add source
        </button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

/** Self-written flashcards, each on its own review clock; the checker flags, the student fixes. */
export function CardsSection({ item, cards }: SourcesProps) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [a, setA] = useState("");
  const [check, setCheck] = useState("");
  const [checking, setChecking] = useState(false);
  const reset = () => {
    setQ("");
    setA("");
    setCheck("");
  };
  const runCheck = async () => {
    if (!q.trim() || !a.trim() || checking) return;
    setChecking(true);
    setCheck("");
    setCheck(await cards.reviewCard(q.trim(), a.trim()));
    setChecking(false);
  };
  return (
    <div style={sectionStyle}>
      <Eyebrow>Cards — your own Q → A, each on its own review clock</Eyebrow>
      {(item.cards || []).map((c) => (
        <div key={c.id} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
          <span style={{ fontSize: 13, color: C.ink, flex: 1 }}>▸ {c.q}</span>
          <span style={{ ...mono, fontSize: 11, color: C.inkSoft }}>
            lvl {Math.max(0, c.sr?.idx || 0) + 1}
          </span>
          <button type="button" onClick={() => cards.removeCard(item, c.id)} style={ghost(8)}>
            remove
          </button>
        </div>
      ))}
      {open ? (
        <div style={{ marginTop: 6 }}>
          <input
            value={q}
            onChange={(ev) => setQ(ev.target.value)}
            placeholder="Question — in your own words"
            aria-label="Card question"
            style={{ ...smallInput, marginBottom: 6 }}
          />
          <textarea
            value={a}
            onChange={(ev) => setA(ev.target.value)}
            rows={2}
            placeholder="Answer — also yours"
            aria-label="Card answer"
            style={{ ...smallInput, padding: "8px 10px" }}
          />
          {check && (
            <div style={{ ...quote, marginTop: 6 }}>
              {check}
              <div style={hintLabel}>she flags — you fix. edit above, then add.</div>
            </div>
          )}
          <div style={{ display: "flex", gap: 6, marginTop: 6, flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => void runCheck()}
              disabled={checking}
              style={{ ...chipTint(9, "6px 12px"), cursor: checking ? "wait" : "pointer" }}
            >
              {checking ? "reviewing…" : "⚖ check this card"}
            </button>
            <button
              type="button"
              onClick={() => {
                if (cards.addCard(item, q, a)) reset();
              }}
              style={chipSolid(9, "6px 12px")}
            >
              add card — first review tomorrow
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                reset();
              }}
              style={ghost(9)}
            >
              done
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          style={{
            ...chip({ color: C.line, fg: C.inkSoft, size: 9, padding: "5px 12px" }),
            marginTop: 2,
          }}
        >
          ＋ add card
        </button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

interface GapsProps {
  entry: Entry;
  archive: Pick<Archive, "gapsOf">;
  gaps: Gaps;
}

/** The relearn list pinned by quiz verdicts, with human resources to close each gap. */
export function GapsSection({ entry, archive, gaps }: GapsProps) {
  const [openKey, setOpenKey] = useState<string | null>(null);
  const list = archive.gapsOf(entry);
  if (!list.length) return null;
  return (
    <div style={sectionStyle}>
      <Eyebrow color={C.rec}>To relearn — from your quiz verdicts</Eyebrow>
      {list.map((g, gi) => {
        const gk = entry.key + gi;
        const resOpen = openKey === gk;
        return (
          <div key={gi} style={{ marginBottom: 8 }}>
            <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
              <button
                type="button"
                onClick={() => gaps.toggle(entry, gi)}
                title={g.done ? "Mark as not learned" : "Mark as learned"}
                aria-pressed={g.done}
                style={{
                  ...mono,
                  fontSize: 12,
                  background: "transparent",
                  border: `1.5px solid ${g.done ? C.ok : C.rec}`,
                  color: g.done ? C.ok : C.rec,
                  borderRadius: 4,
                  width: 20,
                  height: 20,
                  lineHeight: "16px",
                  cursor: "pointer",
                  flexShrink: 0,
                  padding: 0,
                }}
              >
                {g.done ? "✓" : ""}
              </button>
              <span
                style={{
                  fontSize: 13,
                  color: g.done ? C.inkSoft : C.ink,
                  textDecoration: g.done ? "line-through" : "none",
                  flex: 1,
                }}
              >
                {g.text}
              </span>
              {!g.done && (
                <button
                  type="button"
                  onClick={() => setOpenKey(resOpen ? null : gk)}
                  style={{
                    ...chip({
                      color: resOpen ? C.accent : C.line,
                      bg: resOpen ? C.accentSoft : "transparent",
                      fg: resOpen ? C.accent : C.inkSoft,
                      size: 9,
                      padding: "3px 8px",
                      radius: 5,
                    }),
                    flexShrink: 0,
                  }}
                >
                  {resOpen
                    ? "▾ hide"
                    : `▸ resources${g.resources?.length ? ` (${g.resources.length})` : ""}`}
                </button>
              )}
              <button
                type="button"
                onClick={() => gaps.remove(entry, gi)}
                style={{ ...ghost(8), flexShrink: 0 }}
              >
                remove
              </button>
            </div>
            {!g.done && resOpen && (
              <div
                style={{
                  display: "flex",
                  gap: 6,
                  flexWrap: "wrap",
                  margin: "5px 0 0 28px",
                  alignItems: "center",
                }}
              >
                <button
                  type="button"
                  onClick={() => void gaps.findResources(entry, gi)}
                  disabled={!!gaps.busyKey}
                  style={{
                    ...chipTint(9, "4px 9px"),
                    borderRadius: 5,
                    opacity: gaps.busyKey && gaps.busyKey !== gk ? 0.4 : 1,
                  }}
                >
                  {gaps.busyKey === gk ? "searching…" : "✦ find resources"}
                </button>
                <a
                  href={
                    "https://www.youtube.com/results?search_query=" + encodeURIComponent(g.text)
                  }
                  target="_blank"
                  rel="noreferrer"
                  style={{
                    ...chip({ color: C.ink, size: 9, padding: "4px 9px", radius: 5 }),
                    textDecoration: "none",
                  }}
                >
                  ▶ youtube
                </a>
                <a
                  href={"https://www.google.com/search?q=" + encodeURIComponent(g.text)}
                  target="_blank"
                  rel="noreferrer"
                  style={{
                    ...chip({ color: C.ink, size: 9, padding: "4px 9px", radius: 5 }),
                    textDecoration: "none",
                  }}
                >
                  web
                </a>
              </div>
            )}
            {!g.done && resOpen && g.resources && g.resources.length > 0 && (
              <div
                style={{
                  margin: "6px 0 0 28px",
                  borderLeft: `2px solid ${C.accentSoft}`,
                  paddingLeft: 10,
                }}
              >
                {g.resources.map((r, ri) => (
                  <a
                    key={ri}
                    href={r.url}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      display: "block",
                      fontSize: 13,
                      color: C.accent,
                      textDecoration: "none",
                      padding: "2px 0",
                    }}
                  >
                    {r.kind === "video" ? "▶ " : "📄 "}
                    {r.title}
                  </a>
                ))}
              </div>
            )}
          </div>
        );
      })}
      {gaps.note && (
        <div style={{ ...mono, fontSize: 11, color: C.inkSoft, marginLeft: 28 }}>{gaps.note}</div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

interface HistoryProps {
  entry: Entry;
  items: Item[];
  archive: Pick<Archive, "historyOf" | "deleteSession">;
  coach: Pick<Coach, "loadSession" | "saveGapsFromChat" | "gapBusyId">;
  cards: SourcesAndCards;
}

/** Past blurts and sessions on this entry. */
export function HistorySection({ entry, items, archive, coach, cards }: HistoryProps) {
  const [open, setOpen] = useState<string | null>(null);
  const h = archive.historyOf(entry);
  if (!h.chats.length && !h.blurts.length) return null;
  return (
    <div style={sectionStyle}>
      <Eyebrow color={C.accent}>Review history</Eyebrow>
      {h.blurts.map((bl, bi) => {
        const k = entry.key + "bl" + bi;
        return (
          <div key={k} style={{ marginBottom: 4 }}>
            <button
              type="button"
              onClick={() => setOpen(open === k ? null : k)}
              style={{
                background: "transparent",
                border: "none",
                padding: "2px 0",
                cursor: "pointer",
                fontSize: 13,
                textAlign: "left",
                color: C.ink,
              }}
            >
              <span style={{ ...mono, fontSize: 11, color: bl.ok ? C.ok : C.rec, marginRight: 6 }}>
                blurt · {bl.ok ? "got it" : "struggled"}
              </span>
              {new Date(bl.ts).toLocaleDateString()}
            </button>
            {open === k && bl.text && (
              <div
                style={{
                  fontSize: 13,
                  color: C.inkSoft,
                  whiteSpace: "pre-wrap",
                  padding: "4px 0 4px 12px",
                  borderLeft: `2px solid ${C.line}`,
                }}
              >
                {bl.text}
              </div>
            )}
          </div>
        );
      })}
      {h.chats.map((s) => {
        const k = "s" + s.id;
        return (
          <div key={k} style={{ marginBottom: 4 }}>
            <button
              type="button"
              onClick={() => setOpen(open === k ? null : k)}
              style={{
                background: "transparent",
                border: "none",
                padding: "2px 0",
                cursor: "pointer",
                fontSize: 13,
                textAlign: "left",
                color: C.ink,
              }}
            >
              <span style={{ ...mono, fontSize: 11, color: C.accent, marginRight: 6 }}>
                {s.mode || "debrief"}
              </span>
              {new Date(s.ts).toLocaleDateString()}
            </button>
            {open === k && (
              <div style={{ padding: "4px 0 4px 12px", borderLeft: `2px solid ${C.line}` }}>
                <div
                  style={{
                    fontSize: 13,
                    color: C.inkSoft,
                    whiteSpace: "pre-wrap",
                    maxHeight: 180,
                    overflowY: "auto",
                  }}
                >
                  {s.msgs
                    .filter((m) => !m.hidden)
                    .map((m) => (m.role === "user" ? "You: " : "Officer: ") + m.content)
                    .join("\n\n")}
                </div>
                <div style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    onClick={() => coach.loadSession(s)}
                    style={{ ...chipTint(9, "4px 10px"), borderRadius: 5 }}
                  >
                    Continue
                  </button>
                  <button
                    type="button"
                    onClick={() => void coach.saveGapsFromChat(s)}
                    disabled={!!coach.gapBusyId}
                    style={{
                      ...chip({ color: C.ok, size: 9, padding: "4px 10px", radius: 5 }),
                      opacity: coach.gapBusyId && coach.gapBusyId !== s.id ? 0.4 : 1,
                    }}
                  >
                    {coach.gapBusyId === s.id ? "extracting…" : "save gaps"}
                  </button>
                  <button
                    type="button"
                    onClick={() => archive.deleteSession(s.id)}
                    style={{ ...ghost(9), padding: "4px 8px" }}
                  >
                    delete
                  </button>
                  <button
                    type="button"
                    onClick={() => cards.toggleHarvest(s)}
                    style={chip({
                      color: cards.harvestFor === s.id ? C.accent : C.line,
                      bg: cards.harvestFor === s.id ? C.accentSoft : "transparent",
                      fg: cards.harvestFor === s.id ? C.accent : C.inkSoft,
                      size: 9,
                      padding: "4px 10px",
                      radius: 5,
                    })}
                  >
                    harvest cards
                  </button>
                </div>
                {cards.harvestFor === s.id && (
                  <HarvestPanel session={s} items={items} cards={cards} />
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------

interface LinksProps {
  entry: Entry;
  archive: Archive;
  onOpen: (key: string) => void;
}

/** Links the student made, plus word-overlap suggestions they may accept. */
export function LinksSection({ entry, archive, onOpen }: LinksProps) {
  const [pick, setPick] = useState("");
  const myLinks = archive
    .linkedKeysOf(entry.key)
    .map((k) => archive.entryByKey(k))
    .filter((e): e is Entry => !!e);
  const suggestions = archive.suggestedFor(entry);
  return (
    <div style={sectionStyle}>
      <Eyebrow color={C.accent}>Your links</Eyebrow>
      {myLinks.length === 0 && (
        <div style={{ fontSize: 12, color: C.inkSoft }}>
          None yet — connect this to another idea below.
        </div>
      )}
      {myLinks.map((r) => (
        <div key={r.key} style={{ marginBottom: 3 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <button
              type="button"
              onClick={() => onOpen(r.key)}
              style={{
                background: "transparent",
                border: "none",
                padding: "3px 0",
                cursor: "pointer",
                color: C.accent,
                fontSize: 13,
                textAlign: "left",
              }}
            >
              ⇄ {r.title}
            </button>
            <button
              type="button"
              onClick={() => archive.removeLink(entry.key, r.key)}
              style={ghost(8)}
            >
              unlink
            </button>
          </div>
          {archive.linkNoteOf(entry.key, r.key) && (
            <div style={{ fontSize: 12, color: C.inkSoft, fontStyle: "italic", marginLeft: 14 }}>
              {archive.linkNoteOf(entry.key, r.key)}
            </div>
          )}
        </div>
      ))}
      <div
        style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap", alignItems: "center" }}
      >
        <select
          value={pick}
          onChange={(ev) => setPick(ev.target.value)}
          aria-label="Link this entry to"
          style={{
            flex: 1,
            minWidth: 180,
            border: `1px solid ${C.line}`,
            borderRadius: 6,
            padding: "7px 8px",
            fontSize: 12,
            background: C.bg,
            color: C.ink,
          }}
        >
          <option value="">Link this to…</option>
          {archive.allEntries
            .filter((x) => x.key !== entry.key && !archive.isLinked(entry.key, x.key))
            .map((x) => (
              <option key={x.key} value={x.key}>
                [{x.kind}] {x.title.slice(0, 60)}
              </option>
            ))}
        </select>
        <button
          type="button"
          onClick={() => {
            archive.addLink(entry.key, pick);
            setPick("");
          }}
          style={chipSolid(10, "7px 12px")}
        >
          + link
        </button>
      </div>
      {suggestions.length > 0 && (
        <div style={{ marginTop: 10 }}>
          <Eyebrow>Possible connections — your call</Eyebrow>
          {suggestions.map((r) => (
            <div key={r.key} style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <button
                type="button"
                onClick={() => onOpen(r.key)}
                style={{
                  background: "transparent",
                  border: "none",
                  padding: "3px 0",
                  cursor: "pointer",
                  color: C.inkSoft,
                  fontSize: 13,
                  textAlign: "left",
                }}
              >
                ↪ {r.title}
              </button>
              <button
                type="button"
                onClick={() => archive.addLink(entry.key, r.key)}
                style={{ ...chipTint(8, "2px 6px"), borderRadius: 4 }}
              >
                + link
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
