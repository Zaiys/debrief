import type { SourcesAndCards } from "@/features/library/useSourcesAndCards";
import { C, mono } from "@/theme";
import type { Item, Session } from "@/types";

import { Eyebrow } from "../ui/atoms";
import { chipSolid, chipTint, ghost, hintLabel, quote } from "../ui/styles";

interface Props {
  session: Session;
  items: Item[];
  cards: SourcesAndCards;
}

/** Harvest cards from a past session: her questions, your answers — written from memory. */
export function HarvestPanel({ session, items, cards }: Props) {
  const fixed = !!session.sourceKey && session.sourceKey.startsWith("n");
  const topicIds = (session.topics || [])
    .filter((k) => k.startsWith("n"))
    .map((k) => Number(k.slice(1)));
  const targets = fixed
    ? items.filter((i) => "n" + i.id === session.sourceKey)
    : topicIds.length
      ? items.filter((i) => topicIds.includes(i.id))
      : items.filter((i) => i.status !== "decision");
  const readyCount = cards.harvestRows.filter((r) => r.keep && r.q.trim() && r.a.trim()).length;
  const canSave = readyCount > 0 && !!cards.harvestTarget;

  return (
    <div
      style={{
        background: C.cardDeep,
        border: `1px solid ${C.accent}`,
        borderRadius: 8,
        padding: 12,
        marginTop: 10,
      }}
    >
      <Eyebrow color={C.accent}>Harvest cards — her questions, your answers</Eyebrow>
      <div style={{ ...mono, fontSize: 11, color: C.inkSoft, marginBottom: 8 }}>
        tick the questions worth keeping · edit them freely · every answer is written by you, from
        memory
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          marginBottom: 10,
          flexWrap: "wrap",
        }}
      >
        <span style={{ ...mono, fontSize: 11, color: C.inkSoft }}>cards land on:</span>
        {fixed ? (
          <span style={{ fontSize: 13, color: C.ink }}>
            {targets[0]?.text ? targets[0].text.slice(0, 60) : "(note missing)"}
          </span>
        ) : (
          <select
            value={cards.harvestTarget}
            onChange={(ev) => cards.setHarvestTarget(ev.target.value)}
            aria-label="Note to add cards to"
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
            <option value="">Pick the topic&apos;s note…</option>
            {targets.map((i) => (
              <option key={i.id} value={i.id}>
                {i.text.slice(0, 60)}
              </option>
            ))}
          </select>
        )}
      </div>
      {cards.harvestRows.length === 0 && (
        <div style={{ fontSize: 13, color: C.inkSoft }}>No questions found in this transcript.</div>
      )}
      {cards.harvestRows.map((r, i) => (
        <div
          key={i}
          style={{
            marginBottom: 10,
            borderTop: i ? `1px dashed ${C.line}` : "none",
            paddingTop: i ? 10 : 0,
          }}
        >
          <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
            <button
              type="button"
              onClick={() => cards.updateHarvestRow(i, { keep: !r.keep })}
              title={r.keep ? "Drop this question" : "Keep this question"}
              aria-pressed={r.keep}
              style={{
                ...mono,
                fontSize: 12,
                background: "transparent",
                border: `1.5px solid ${r.keep ? C.ok : C.line}`,
                color: r.keep ? C.ok : C.inkSoft,
                borderRadius: 4,
                width: 20,
                height: 20,
                lineHeight: "16px",
                cursor: "pointer",
                flexShrink: 0,
                padding: 0,
              }}
            >
              {r.keep ? "✓" : ""}
            </button>
            <input
              value={r.q}
              onChange={(ev) => cards.updateHarvestRow(i, { q: ev.target.value })}
              aria-label="Card question"
              style={{
                flex: 1,
                border: `1px solid ${C.line}`,
                borderRadius: 6,
                padding: "6px 9px",
                fontSize: 13,
                background: C.bg,
                color: r.keep ? C.ink : C.inkSoft,
              }}
            />
          </div>
          {r.keep && (
            <div style={{ margin: "6px 0 0 28px" }}>
              <textarea
                value={r.a}
                onChange={(ev) => cards.updateHarvestRow(i, { a: ev.target.value })}
                rows={2}
                placeholder="your answer, from memory — this is a retrieval rep"
                aria-label="Card answer"
                style={{
                  width: "100%",
                  border: `1px solid ${C.line}`,
                  borderRadius: 6,
                  padding: "7px 9px",
                  fontSize: 13,
                  background: C.bg,
                  color: C.ink,
                }}
              />
              {r.check && (
                <div style={{ ...quote, marginTop: 6 }}>
                  {r.check}
                  <div style={hintLabel}>she flags — you fix. edit above.</div>
                </div>
              )}
              <button
                type="button"
                onClick={() => void cards.checkHarvestRow(i)}
                disabled={cards.harvestChecking !== null || !r.q.trim() || !r.a.trim()}
                style={{
                  ...chipTint(9, "5px 10px"),
                  marginTop: 6,
                  cursor: cards.harvestChecking === i ? "wait" : "pointer",
                  opacity: cards.harvestChecking !== null && cards.harvestChecking !== i ? 0.4 : 1,
                }}
              >
                {cards.harvestChecking === i ? "reviewing…" : "⚖ check this card"}
              </button>
            </div>
          )}
        </div>
      ))}
      <div
        style={{ display: "flex", gap: 8, marginTop: 10, alignItems: "center", flexWrap: "wrap" }}
      >
        <button
          type="button"
          onClick={cards.saveHarvest}
          disabled={!canSave}
          style={{
            ...chipSolid(9, "7px 14px"),
            cursor: canSave ? "pointer" : "not-allowed",
            opacity: canSave ? 1 : 0.5,
          }}
        >
          add {readyCount} card{readyCount === 1 ? "" : "s"} — first review tomorrow
        </button>
        <button type="button" onClick={cards.closeHarvest} style={ghost(9)}>
          close
        </button>
        <span style={{ ...mono, fontSize: 11, color: C.inkSoft }}>
          only ticked questions with your own answer are added
        </span>
      </div>
    </div>
  );
}
