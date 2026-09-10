import { useEffect, useRef } from "react";

import type { Coach } from "@/features/coach/useCoach";
import type { Voices } from "@/features/voice/useVoices";
import { C, mono } from "@/theme";

import { Eyebrow, MicButton } from "../ui/atoms";
import { chip, chipSolid, ghost, hintLabel, quote, solid, textarea } from "../ui/styles";

interface Props {
  coach: Coach;
  voices: Voices;
}

/** The live debrief: she only asks, you do the explaining. */
export function DebriefTab({ coach, voices }: Props) {
  const { msgs, thinking, speech } = coach;
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs, thinking]);
  const inDrill = coach.mode === "drill" && msgs.length >= 1;
  const canSaveGaps = msgs.length >= 2 && coach.hasHome;

  return (
    <section>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 8,
        }}
      >
        <Eyebrow color={C.accent}>Live debrief — it only asks. You do the explaining.</Eyebrow>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          {voices.list.length > 0 && (
            <select
              value={voices.voiceURI}
              onChange={(e) => voices.choose(e.target.value, "Understood. Let's continue.")}
              aria-label="Officer voice"
              style={{
                ...mono,
                fontSize: 10,
                padding: "6px 8px",
                border: `1px solid ${C.ink}`,
                borderRadius: 6,
                background: C.card,
                color: C.ink,
                maxWidth: 170,
              }}
            >
              <option value="">voice: auto (female)</option>
              {voices.list.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name.slice(0, 28)}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={coach.newSession}
            style={chip({ color: C.ink, padding: "6px 10px" })}
          >
            new session
          </button>
          <button
            type="button"
            onClick={() => {
              if (voices.voiceOut) {
                try {
                  window.speechSynthesis.cancel();
                } catch {
                  /* no synthesis */
                }
              }
              voices.setVoiceOut(!voices.voiceOut);
            }}
            style={chip({
              color: C.ink,
              bg: voices.voiceOut ? C.ink : "transparent",
              fg: voices.voiceOut ? C.bg : C.ink,
              padding: "6px 10px",
            })}
          >
            {voices.voiceOut ? "voice replies on" : "voice replies off"}
          </button>
        </div>
      </div>

      <div
        style={{
          background: C.cardDeep,
          border: `1px solid ${C.line}`,
          borderRadius: 16,
          minHeight: 280,
          maxHeight: 420,
          overflowY: "auto",
          padding: 14,
          marginTop: 8,
        }}
      >
        {msgs.length === 0 && (
          <p style={{ color: C.inkSoft, fontSize: 14 }}>
            Start explaining any idea — out loud with the mic, or by typing. Say &quot;I&apos;m
            done&quot; when finished and you&apos;ll get honest feedback on the gaps.
          </p>
        )}
        {msgs.map((m, idx) =>
          m.hidden ? null : (
            <div
              key={idx}
              style={{
                marginBottom: 12,
                display: "flex",
                justifyContent: m.role === "user" ? "flex-end" : "flex-start",
              }}
            >
              <div
                style={{
                  maxWidth: "85%",
                  padding: "10px 13px",
                  borderRadius: 10,
                  fontSize: 14,
                  whiteSpace: "pre-wrap",
                  background: m.role === "user" ? C.accent : C.cardDeep,
                  color: m.role === "user" ? C.onAccent : C.ink,
                  border: m.role === "user" ? "none" : `1px solid ${C.line}`,
                }}
              >
                {m.role === "assistant" && (
                  <div style={{ ...mono, fontSize: 8, color: C.accent, marginBottom: 4 }}>
                    officer
                  </div>
                )}
                {m.content}
              </div>
            </div>
          ),
        )}
        {thinking && (
          <div style={{ ...mono, fontSize: 10, color: C.inkSoft }}>officer is thinking…</div>
        )}
        <div ref={endRef} />
      </div>

      {coach.gapPrompt && (
        <div
          style={{
            display: "flex",
            gap: 8,
            alignItems: "center",
            flexWrap: "wrap",
            background: C.accentSoft,
            border: `1px solid ${C.line}`,
            borderRadius: 8,
            padding: "10px 12px",
            marginTop: 10,
          }}
        >
          <span style={{ fontSize: 13, flex: 1, minWidth: 180 }}>
            Verdict received — save the gaps to their topics?
          </span>
          <button
            type="button"
            onClick={() => void coach.extractGaps()}
            style={chipSolid(9, "7px 14px")}
          >
            save gaps
          </button>
          <button type="button" onClick={() => coach.setGapPrompt(false)} style={ghost(9)}>
            not now
          </button>
        </div>
      )}
      {coach.drillHint && (
        <div style={{ ...quote, marginTop: 10 }}>
          {coach.drillHint}
          <div style={hintLabel}>
            quoted from your own material — never an answer · counted in her verdict
          </div>
        </div>
      )}

      <div style={{ display: "flex", gap: 10, marginTop: 12, alignItems: "flex-start" }}>
        <textarea
          value={coach.input + (speech.interim ? " " + speech.interim : "")}
          onChange={(e) => coach.setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void coach.send();
            }
          }}
          placeholder="Explain your idea… (Enter to send)"
          aria-label="Your explanation"
          rows={2}
          style={{ ...textarea, border: `1px solid ${speech.listening ? C.rec : C.line}` }}
        />
        <MicButton
          listening={speech.listening}
          supported={speech.supported}
          onClick={speech.toggle}
          size={52}
        />
      </div>
      <div
        style={{ display: "flex", gap: 10, marginTop: 10, alignItems: "center", flexWrap: "wrap" }}
      >
        <button
          type="button"
          onClick={() => void coach.send()}
          disabled={thinking}
          style={{ ...solid(), cursor: thinking ? "wait" : "pointer", opacity: thinking ? 0.6 : 1 }}
        >
          Send
        </button>
        {inDrill && (
          <>
            <button
              type="button"
              onClick={() => void coach.send("hint")}
              disabled={thinking}
              style={chip({ color: C.line, fg: C.inkSoft, padding: "10px 14px", radius: 8 })}
            >
              hint (once: topic · twice: clue)
            </button>
            <button
              type="button"
              onClick={() => void coach.drillMaterialHint()}
              disabled={coach.drillHintBusy || thinking}
              style={{
                ...chip({ color: C.line, fg: C.inkSoft, padding: "10px 14px", radius: 8 }),
                cursor: coach.drillHintBusy ? "wait" : "pointer",
              }}
            >
              {coach.drillHintBusy ? "finding…" : "hint from my material"}
            </button>
          </>
        )}
        {canSaveGaps && (
          <button
            type="button"
            onClick={() => void coach.extractGaps()}
            disabled={coach.gapStatus === "working…"}
            style={chip({ color: C.ok, padding: "10px 14px", radius: 8 })}
          >
            Save my gaps → relearn list
          </button>
        )}
        {coach.gapStatus && (
          <span
            style={{
              ...mono,
              fontSize: 9,
              color: coach.gapStatus.startsWith("✓") ? C.ok : C.inkSoft,
            }}
          >
            {coach.gapStatus}
          </span>
        )}
      </div>
    </section>
  );
}
