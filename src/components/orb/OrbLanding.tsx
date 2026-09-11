import { useEffect, useState } from "react";

import { microCopy } from "@/features/assistant/briefing";
import type { Assistant } from "@/features/assistant/useAssistant";
import { BRAND, C, mono } from "@/theme";
import type { OpenTarget } from "@/types";

import { FilePicker } from "../ui/atoms";
import { chip, ghost } from "../ui/styles";
import type { OrbState } from "./drive";
import { Orb } from "./Orb";

interface Props {
  assistant: Assistant;
  assistantName: string;
  userName: string;
  saveName: (name: string) => void;
  orbClean: boolean;
  wakeWord: boolean;
  speaking: boolean;
  themeDark: boolean;
  /** Whether the assistant can reach the model right now (key saved or signed in). */
  aiReady: boolean;
  /** What setting up involves in the current mode, in one clause. */
  setupHint: string;
  /** Jump to Settings → AI access. */
  onSetupAi: () => void;
}

const QUICK_ROUTES: ReadonlyArray<[OpenTarget, string, string]> = [
  ["dump", "dump", "Capture is open."],
  ["focus", "timer", "Your timer."],
  ["rebuild", "rebuild", "Pick a note to rebuild."],
  ["debrief", "debrief", "Go ahead. I'm listening."],
  ["library", "library", "Your library."],
  ["review", "review", "Here's what's due."],
];

const HELP =
  'Ask anything — she knows your notes. Try "dump …", "start a timer", "rebuild" or "library". Hold Space to talk.';

/** The full-screen voice landing: tap the orb to talk, or dive straight into the app. */
export function OrbLanding({
  assistant,
  assistantName,
  userName,
  saveName,
  orbClean,
  wakeWord,
  speaking,
  themeDark,
  aiReady,
  setupHint,
  onSetupAi,
}: Props) {
  const [nameDraft, setNameDraft] = useState("");
  const { speech, vision, visual } = assistant;
  const { listening, start: startListening, stop: stopListening } = speech;

  // Hold Space to talk while the orb is up: down opens the mic, up commits.
  // Ignored while typing, so the name field and dictation boxes keep their spaces.
  useEffect(() => {
    if (!assistant.open) return;
    const typing = (t: EventTarget | null) =>
      t instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName);
    const down = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.repeat || typing(e.target)) return;
      e.preventDefault();
      if (!listening) void startListening();
    };
    const up = (e: KeyboardEvent) => {
      if (e.code !== "Space" || typing(e.target)) return;
      e.preventDefault();
      if (listening) stopListening();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [assistant.open, listening, startListening, stopListening]);

  if (!assistant.open) return null;

  const active = speech.listening || speaking;
  const orbState: OrbState = assistant.thinking
    ? "thinking"
    : speaking
      ? "speaking"
      : speech.micError === "blocked"
        ? "error"
        : assistant.ambientListening
          ? "ambient"
          : speech.listening
            ? "listening"
            : "idle";
  const status = assistant.thinking
    ? "thinking…"
    : speaking
      ? "speaking"
      : assistant.ambientListening
        ? `ambient — say ${assistantName}`
        : speech.listening
          ? "listening…"
          : assistant.ambientOn
            ? "ambient — waking up…"
            : "tap to speak";

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 50,
        background: C.bg,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        textAlign: "center",
      }}
    >
      <h1
        style={{ margin: 0, fontSize: 34, fontWeight: 800, letterSpacing: "-0.02em", color: C.ink }}
      >
        DEBRIEF<span style={{ color: BRAND }}>.</span>
      </h1>
      <div style={{ ...mono, fontSize: 11, color: C.inkSoft, marginTop: 6 }}>
        Explain it or you don&apos;t know it
      </div>

      <div style={{ marginTop: 36 }}>
        <Orb state={orbState} dark={themeDark} onClick={assistant.tap}>
          <span
            style={{
              ...mono,
              fontSize: 11,
              color: active || assistant.thinking ? BRAND : C.inkSoft,
            }}
          >
            {status}
          </span>
        </Orb>
      </div>

      {!aiReady && (
        <button
          type="button"
          onClick={onSetupAi}
          style={{
            marginTop: 18,
            padding: "10px 16px",
            borderRadius: 10,
            border: `1px solid ${BRAND}`,
            background: C.card,
            color: C.ink,
            fontSize: 13,
            lineHeight: 1.5,
            maxWidth: 380,
            textAlign: "left",
            cursor: "pointer",
          }}
        >
          <span style={{ ...mono, fontSize: 11, color: BRAND, display: "block", marginBottom: 2 }}>
            one thing before she can think
          </span>
          She can hear you, but answering needs a model behind her — {setupHint}.{" "}
          <span style={{ color: BRAND, fontWeight: 700 }}>Set it up →</span>
        </button>
      )}

      <div style={{ fontSize: 13, color: C.inkSoft, marginTop: 16, maxWidth: 360 }}>
        {microCopy(new Date().getHours())}
      </div>
      {assistant.dayAction && (
        <div
          style={{
            fontSize: 13,
            color: C.inkSoft,
            marginTop: 8,
            maxWidth: 380,
            fontStyle: "italic",
          }}
        >
          today: {assistant.dayAction}
        </div>
      )}

      <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 16 }}>
        <button
          type="button"
          onClick={assistant.diveIn}
          style={{
            padding: "12px 36px",
            background: C.ink,
            color: C.bg,
            border: "none",
            borderRadius: 999,
            fontSize: 14,
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          Dive in
        </button>
        <FilePicker
          accept="image/*"
          capture="environment"
          onFile={(f) => void vision.pickForOrb(f)}
          title="Snap a diagram or slide, then ask"
          style={{
            ...chip({
              color: vision.pendingImage ? BRAND : C.line,
              fg: vision.pendingImage ? BRAND : C.inkSoft,
              padding: "11px 14px",
              radius: 999,
            }),
          }}
        >
          📷 snap
        </FilePicker>
      </div>

      {vision.pendingImage && (
        <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 10 }}>
          <img
            src={vision.pendingImage.preview}
            alt=""
            style={{
              width: 44,
              height: 44,
              objectFit: "cover",
              borderRadius: 6,
              border: `1px solid ${C.line}`,
            }}
          />
          <span style={{ ...mono, fontSize: 11, color: BRAND }}>
            photo ready — ask your question out loud
          </span>
          <button type="button" onClick={vision.clearPending} style={ghost(9)}>
            ✕
          </button>
        </div>
      )}

      {visual.visual && visual.visualUrl && (
        <div
          style={{
            marginTop: 14,
            width: "100%",
            maxWidth: 420,
            background: C.card,
            border: `1px solid ${C.line}`,
            borderRadius: 10,
            padding: 10,
            textAlign: "left",
          }}
        >
          <img
            src={visual.visualUrl}
            alt={visual.visual.caption}
            style={{ width: "100%", height: "auto", display: "block", borderRadius: 6 }}
          />
          <div style={{ fontSize: 12, color: C.ink, marginTop: 8 }}>{visual.visual.caption}</div>
          <div
            style={{
              display: "flex",
              gap: 8,
              alignItems: "center",
              marginTop: 8,
              flexWrap: "wrap",
            }}
          >
            <button
              type="button"
              onClick={() => void visual.save()}
              style={chip({ color: C.line, fg: C.inkSoft, size: 9 })}
            >
              save image
            </button>
            <button type="button" onClick={visual.close} style={ghost(9)}>
              ✕ close
            </button>
            <span
              style={{
                ...mono,
                fontSize: 11,
                color: visual.visual.domain === "learning" ? C.rec : C.inkSoft,
                marginLeft: "auto",
              }}
            >
              {visual.visual.domain === "learning"
                ? "ephemeral — redraw it from memory when you rebuild"
                : "not kept in the archive"}
            </span>
          </div>
        </div>
      )}

      {wakeWord && (
        <div
          style={{
            fontSize: 12,
            color: assistant.ambientListening ? BRAND : C.inkSoft,
            marginTop: 10,
          }}
        >
          {assistant.ambientListening
            ? `ambient on — say "${assistantName}" any time`
            : `ambient mode — say "${assistantName}" once she's listening`}
        </div>
      )}

      {(!speech.supported || speech.micError) && (
        <div
          style={{
            ...mono,
            fontSize: 11,
            color: C.inkSoft,
            marginTop: 10,
            maxWidth: 360,
            lineHeight: 1.7,
          }}
        >
          mic error: {speech.micError || "none"} · supported: {String(speech.supported)}
          {assistant.diag ? <> · {assistant.diag}</> : null}
        </div>
      )}

      {orbClean ? (
        <div
          style={{
            fontSize: 12,
            color: C.inkSoft,
            marginTop: 22,
            maxWidth: 360,
            lineHeight: 1.7,
          }}
        >
          {HELP}
        </div>
      ) : speech.interim ? (
        <div
          style={{
            fontSize: 15,
            color: C.ink,
            marginTop: 22,
            maxWidth: 380,
            minHeight: 22,
            fontStyle: "italic",
          }}
        >
          &quot;{speech.interim}&quot;
        </div>
      ) : assistant.say ? (
        <div style={{ fontSize: 14, color: C.ink, marginTop: 22, maxWidth: 400, lineHeight: 1.6 }}>
          {assistant.say}
        </div>
      ) : (
        <div
          style={{
            fontSize: 12,
            color: C.inkSoft,
            marginTop: 22,
            maxWidth: 360,
            lineHeight: 1.7,
          }}
        >
          {HELP}
        </div>
      )}

      {speech.micError === "blocked" && (
        <div style={{ fontSize: 13, color: C.rec, marginTop: 12, maxWidth: 340 }}>
          The microphone is blocked in this browser — tap a chip below; she&apos;ll still talk.
        </div>
      )}
      {assistant.note && (
        <div
          style={{
            fontSize: 13,
            color: assistant.note.startsWith("err:") ? C.rec : C.ok,
            marginTop: 12,
            maxWidth: 360,
          }}
        >
          {assistant.note.replace(/^err: /, "")}
        </div>
      )}
      {speech.micError === "no-speech" && (
        <div style={{ fontSize: 13, color: C.inkSoft, marginTop: 12 }}>
          Didn&apos;t catch anything — tap the orb and try again.
        </div>
      )}

      <div
        style={{
          display: "flex",
          gap: 6,
          flexWrap: "wrap",
          justifyContent: "center",
          marginTop: 20,
          maxWidth: 420,
        }}
      >
        {QUICK_ROUTES.map(([intent, label, sayText]) => (
          <button
            key={intent}
            type="button"
            onClick={() => assistant.route(intent, sayText)}
            style={chip({ color: C.line, fg: C.inkSoft, padding: "8px 16px", radius: 999 })}
          >
            {label}
          </button>
        ))}
      </div>

      {!userName && (
        <div
          style={{
            display: "flex",
            gap: 6,
            alignItems: "center",
            marginTop: 18,
            flexWrap: "wrap",
            justifyContent: "center",
          }}
        >
          <span style={{ ...mono, fontSize: 11, color: C.inkSoft }}>what should she call you?</span>
          <input
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") saveName(nameDraft);
            }}
            placeholder="Your name"
            aria-label="Your name"
            style={{
              border: `1px solid ${C.line}`,
              borderRadius: 6,
              padding: "7px 10px",
              fontSize: 13,
              background: C.card,
              color: C.ink,
              width: 130,
            }}
          />
          <button
            type="button"
            onClick={() => saveName(nameDraft)}
            style={{
              ...mono,
              fontSize: 11,
              padding: "7px 12px",
              border: "none",
              background: C.accent,
              color: C.onAccent,
              borderRadius: 6,
              cursor: "pointer",
            }}
          >
            save
          </button>
        </div>
      )}
      {!speech.supported && (
        <div style={{ fontSize: 13, color: C.inkSoft, marginTop: 16, maxWidth: 360 }}>
          This browser has no speech recognition (Chrome and Edge do) — tap an option; she&apos;ll
          still talk.
        </div>
      )}
    </div>
  );
}
