import { groupOf, groupRank } from "@/features/library/entries";
import type { MaterialHints } from "@/features/hints/useMaterialHints";
import { C, mono } from "@/theme";

import { Eyebrow } from "../ui/atoms";
import { EmptyState } from "../ui/EmptyState";
import { chipTint, ghost, hintLabel, quote } from "../ui/styles";
import { EntryCard, type EntryCardProps } from "./EntryCard";

type Props = Omit<EntryCardProps, "entry" | "open" | "onToggle"> & {
  openEntry: string | null;
  setOpenEntry: (key: string | null) => void;
  hints: MaterialHints;
};

/** Search, ask-my-material, and every entry grouped by topic. */
export function ArchivePanel(props: Props) {
  const { archive, hints, openEntry, setOpenEntry } = props;
  const groups = [...new Set(archive.filtered.map(groupOf))].sort(
    (a, b) => groupRank(a) - groupRank(b) || a.localeCompare(b),
  );

  return (
    <>
      <input
        value={archive.query}
        onChange={(e) => archive.setQuery(e.target.value)}
        placeholder="Search notes, rebuilds, recaps, chats…"
        aria-label="Search the library"
        style={{
          width: "100%",
          border: `1px solid ${C.line}`,
          borderRadius: 8,
          padding: "11px 12px",
          fontSize: 15,
          background: C.card,
          color: C.ink,
          marginTop: 10,
        }}
      />
      <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
        <input
          value={hints.askQuery}
          onChange={(e) => hints.setAskQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") void hints.askMaterial(hints.askQuery);
          }}
          placeholder="stuck on a question? ask your material"
          aria-label="Ask your material"
          style={{
            flex: 1,
            border: `1px dashed ${C.line}`,
            borderRadius: 8,
            padding: "9px 12px",
            fontSize: 14,
            background: C.cardDeep,
            color: C.ink,
          }}
        />
        <button
          type="button"
          onClick={() => void hints.askMaterial(hints.askQuery)}
          disabled={hints.askBusy || !hints.askQuery.trim()}
          style={{
            ...chipTint(10, "9px 16px"),
            borderRadius: 8,
            cursor: hints.askBusy ? "wait" : "pointer",
            opacity: hints.askQuery.trim() ? 1 : 0.5,
          }}
        >
          {hints.askBusy ? "searching…" : "ask"}
        </button>
      </div>
      {hints.askResult && (
        <div style={{ ...quote, marginTop: 8 }}>
          {hints.askResult}
          <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 4 }}>
            <span style={hintLabel}>quoted from your own material — never an answer</span>
            <button type="button" onClick={hints.clearAsk} style={ghost(8)}>
              close
            </button>
          </div>
        </div>
      )}
      {archive.suggestions.length > 0 && (
        <div
          style={{
            background: C.card,
            border: `1px solid ${C.line}`,
            borderRadius: 8,
            marginTop: 4,
            overflow: "hidden",
          }}
        >
          {archive.suggestions.map((sg) => (
            <button
              key={sg.key}
              type="button"
              onClick={() => {
                setOpenEntry(sg.key);
                archive.setQuery("");
              }}
              style={{
                display: "block",
                width: "100%",
                textAlign: "left",
                background: "transparent",
                border: "none",
                padding: "9px 12px",
                cursor: "pointer",
                color: C.ink,
                borderBottom: `1px solid ${C.line}`,
              }}
            >
              <span style={{ ...mono, fontSize: 11, color: C.inkSoft, marginRight: 8 }}>
                {sg.kind}
              </span>
              <span style={{ fontSize: 13 }}>{sg.title}</span>
            </button>
          ))}
        </div>
      )}

      <div style={{ marginTop: 14 }}>
        {archive.allEntries.length === 0 && (
          <EmptyState title="Your library fills itself">
            Everything you dump, rebuild, recap or debrief lands here on its own, grouped by topic
            and searchable. Start on Today with one thought, or add the book you&apos;re reading.
          </EmptyState>
        )}
        {archive.allEntries.length > 0 && archive.filtered.length === 0 && (
          <p style={{ color: C.inkSoft, fontSize: 14 }}>No matches — try a different word.</p>
        )}
        {groups.map((gn) => (
          <div key={gn} style={{ marginBottom: 16 }}>
            <Eyebrow>{gn}</Eyebrow>
            {archive.filtered
              .filter((x) => groupOf(x) === gn)
              .map((e) => (
                <EntryCard
                  key={e.key}
                  {...props}
                  entry={e}
                  open={openEntry === e.key}
                  onToggle={() => setOpenEntry(openEntry === e.key ? null : e.key)}
                />
              ))}
          </div>
        ))}
      </div>
    </>
  );
}
