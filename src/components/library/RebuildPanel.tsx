import type { Rebuild } from "@/features/rebuild/useRebuild";
import { C, mono } from "@/theme";
import type { Item } from "@/types";

import { Eyebrow, MicButton } from "../ui/atoms";
import { ghost, solid, textarea } from "../ui/styles";

interface Props {
  rebuild: Rebuild;
  active: Item;
  onDebrief: (item: Item) => void;
}

/** Rebuild a note from memory, then compare against the original. */
export function RebuildPanel({ rebuild, active, onDebrief }: Props) {
  const { speech } = rebuild;
  return (
    <section>
      <Eyebrow color={C.accent}>
        Rebuild — from memory, in your own words. No peeking, no AI.
      </Eyebrow>
      {active.taught && (
        <div style={{ ...mono, fontSize: 11, color: C.rec, marginBottom: 8 }}>
          taught by AI — verify against a real source, then rebuild from memory
        </div>
      )}
      {active.visual && (
        <div style={{ ...mono, fontSize: 11, color: C.rec, marginBottom: 8 }}>
          she showed you a diagram — REDRAW it from memory when you rebuild. Sketch it from memory
          first — on paper or in your head — then write.
        </div>
      )}
      {active.researchMap && (
        <div style={{ ...mono, fontSize: 11, color: C.accent, marginBottom: 8 }}>
          research map — read the sources, then rebuild
        </div>
      )}
      <div style={{ ...mono, fontSize: 11, color: C.inkSoft, marginBottom: 14 }}>
        Topic: {active.text.slice(0, 60)}
        {active.text.length > 60 ? "…" : ""}
      </div>
      <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
        <textarea
          value={rebuild.draft + (speech.interim ? " " + speech.interim : "")}
          onChange={(e) => rebuild.setDraft(e.target.value)}
          placeholder="Explain it like you're telling a friend. Type it, or hit the mic and say it out loud."
          aria-label="Your rebuild"
          rows={8}
          style={{ ...textarea, border: `1px solid ${speech.listening ? C.rec : C.line}` }}
        />
        <MicButton
          listening={speech.listening}
          supported={speech.supported}
          onClick={speech.toggle}
          size={52}
        />
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
        {!rebuild.revealed ? (
          <button
            type="button"
            onClick={() => rebuild.setRevealed(true)}
            style={solid(C.ink, C.bg, "10px 18px")}
          >
            Done — reveal my original note
          </button>
        ) : (
          <>
            <button type="button" onClick={rebuild.finish} style={solid(C.ok, C.onOk, "10px 18px")}>
              Save rebuild
            </button>
            <button
              type="button"
              onClick={() => {
                rebuild.finish();
                onDebrief({ ...active, rebuild: rebuild.draft.trim() });
              }}
              style={solid(C.accent, C.onAccent, "10px 18px")}
            >
              Save + get debriefed on it
            </button>
          </>
        )}
        <button
          type="button"
          onClick={rebuild.cancel}
          style={{ ...ghost(10), padding: "10px 12px" }}
        >
          cancel
        </button>
      </div>
      {rebuild.revealed && (
        <div
          style={{
            marginTop: 18,
            background: C.accentSoft,
            border: `1px solid ${C.accent}`,
            borderRadius: 8,
            padding: 14,
          }}
        >
          <Eyebrow color={C.accent}>Original note — check yourself</Eyebrow>
          <div style={{ fontSize: 14, whiteSpace: "pre-wrap" }}>{active.text}</div>
        </div>
      )}
    </section>
  );
}
