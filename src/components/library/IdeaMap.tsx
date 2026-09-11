import type { Archive } from "@/features/library/useArchive";
import { C, mono } from "@/theme";
import type { Link } from "@/types";

import { Eyebrow } from "../ui/atoms";
import { chip, chipSolid, ghost } from "../ui/styles";

interface Props {
  archive: Archive;
  links: Link[];
  onOpen: (key: string) => void;
}

/** Every entry on a ring, linked ideas joined; plus the connection workout. */
export function IdeaMap({ archive, links, onOpen }: Props) {
  const { allEntries, mapNodes, nodeByKey, linkedKeysOf } = archive;
  return (
    <div
      style={{
        marginTop: 12,
        background: C.card,
        border: `1px solid ${C.line}`,
        borderRadius: 10,
        padding: 8,
      }}
    >
      {allEntries.filter((x) => x.kind !== "chat").length >= 2 && (
        <ConnectionWorkout archive={archive} />
      )}
      {allEntries.length === 0 ? (
        <p style={{ color: C.inkSoft, fontSize: 14, padding: 10 }}>
          Nothing to map yet — save some notes first.
        </p>
      ) : (
        <>
          <svg
            viewBox="0 0 640 490"
            role="img"
            aria-label="Idea map"
            style={{ width: "100%", height: "auto", display: "block" }}
          >
            {links.map((l, idx) => {
              const a = nodeByKey(l.a);
              const b = nodeByKey(l.b);
              if (!a || !b) return null;
              return (
                <line
                  key={idx}
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  stroke={C.link}
                  strokeWidth="1.5"
                  opacity="0.55"
                />
              );
            })}
            {mapNodes.map((n) => (
              <g key={n.key} onClick={() => onOpen(n.key)} style={{ cursor: "pointer" }}>
                <circle
                  cx={n.x}
                  cy={n.y}
                  r={linkedKeysOf(n.key).length > 0 ? 11 : 7}
                  fill={n.kind === "book" ? C.ok : n.kind === "chat" ? C.inkSoft : C.accent}
                />
                <text
                  x={n.x}
                  y={n.y - 15}
                  textAnchor="middle"
                  style={{
                    fontSize: 11,
                    fill: C.ink,
                    fontFamily: "ui-monospace, Menlo, monospace",
                  }}
                >
                  {n.title.slice(0, 18)}
                  {n.title.length > 18 ? "…" : ""}
                </text>
              </g>
            ))}
          </svg>
          <div
            style={{
              ...mono,
              fontSize: 11,
              color: C.inkSoft,
              padding: "4px 8px 6px",
              display: "flex",
              gap: 14,
              flexWrap: "wrap",
            }}
          >
            <span>
              <span style={{ color: C.accent }}>●</span> note
            </span>
            <span>
              <span style={{ color: C.ok }}>●</span> book
            </span>
            <span>
              <span style={{ color: C.inkSoft }}>●</span> chat
            </span>
            <span>bigger dot = has links · tap a dot to open</span>
          </div>
        </>
      )}
    </div>
  );
}

function ConnectionWorkout({ archive }: { archive: Archive }) {
  const { connPair, connText, setConnText, newConnPair, saveConn, closeConn, entryByKey } = archive;
  return (
    <div style={{ borderBottom: `1px dashed ${C.line}`, padding: "8px 8px 14px", marginBottom: 8 }}>
      {!connPair ? (
        <button
          type="button"
          onClick={newConnPair}
          style={chip({ color: C.line, fg: C.inkSoft, size: 9, padding: "7px 14px", radius: 999 })}
        >
          ⇄ connection workout — how do two of your ideas relate?
        </button>
      ) : (
        <div>
          <Eyebrow color={C.accent}>
            How do these two relate? Making the connection is the workout.
          </Eyebrow>
          <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 6 }}>
            {entryByKey(connPair[0])?.title}
            <span style={{ color: C.inkSoft, fontWeight: 400 }}> ⇄ </span>
            {entryByKey(connPair[1])?.title}
          </div>
          <textarea
            value={connText}
            onChange={(ev) => setConnText(ev.target.value)}
            rows={2}
            placeholder="They relate because…"
            aria-label="How the two ideas relate"
            style={{
              width: "100%",
              border: `1px solid ${C.line}`,
              borderRadius: 8,
              padding: "8px 10px",
              fontSize: 14,
              background: C.bg,
              color: C.ink,
            }}
          />
          <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
            <button
              type="button"
              onClick={saveConn}
              disabled={!connText.trim()}
              style={{
                ...chipSolid(9, "7px 14px"),
                cursor: connText.trim() ? "pointer" : "not-allowed",
                opacity: connText.trim() ? 1 : 0.5,
              }}
            >
              link them
            </button>
            <button
              type="button"
              onClick={newConnPair}
              style={chip({ color: C.line, fg: C.inkSoft, size: 9, padding: "7px 12px" })}
            >
              skip pair
            </button>
            <button type="button" onClick={closeConn} style={ghost(9)}>
              close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
