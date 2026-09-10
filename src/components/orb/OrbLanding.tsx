import { useState } from "react";

import { microCopy } from "@/features/assistant/briefing";
import type { Assistant } from "@/features/assistant/useAssistant";
import type { Voices } from "@/features/voice/useVoices";
import { BRAND, C, mono } from "@/theme";
import type { OpenTarget } from "@/types";

import { FilePicker } from "../ui/atoms";
import { chip, ghost } from "../ui/styles";
import { VoiceCard } from "../voice/VoiceCard";

interface Props {
  assistant: Assistant;
  voices: Voices;
  assistantName: string;
  userName: string;
  saveName: (name: string) => void;
  orbClean: boolean;
  wakeWord: boolean;
  speaking: boolean;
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
  'ask anything — she knows your notes · "dump …" · "start a timer" · "rebuild" · "library"';

/** The full-screen voice landing: tap the orb to talk, or dive straight into the app. */
export function OrbLanding({
  assistant,
  voices,
  assistantName,
  userName,
  saveName,
  orbClean,
  wakeWord,
  speaking,
}: Props) {
  const [nameDraft, setNameDraft] = useState("");
  const { speech, vision, visual } = assistant;
  if (!assistant.open) return null;

  const active = speech.listening || speaking;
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
      <div style={{ ...mono, fontSize: 10, color: C.inkSoft, marginTop: 6 }}>
        Explain it or you don&apos;t know it
      </div>

      <div style={{ position: "relative", marginTop: 44 }}>
        {speaking && (
          <>
            <div
              style={{
                position: "absolute",
                inset: -12,
                borderRadius: "50%",
                border: `3px dashed ${BRAND}`,
                animation: "spin 8s linear infinite",
                pointerEvents: "none",
              }}
            />
            <div
              style={{
                position: "absolute",
                inset: -24,
                borderRadius: "50%",
                border: `1px solid ${BRAND}`,
                animation: "ringPulse 1.5s ease-in-out infinite",
                pointerEvents: "none",
              }}
            />
          </>
        )}
        <button
          type="button"
          onClick={assistant.tap}
          aria-label="Talk to the assistant"
          style={{
            width: 190,
            height: 190,
            borderRadius: "50%",
            border: `2px solid ${active ? BRAND : C.ink}`,
            background: C.card,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            animation: assistant.ambientListening
              ? "ambientPulse 3s ease-in-out infinite"
              : speech.listening
                ? "pulse 1.4s infinite"
                : "breathe 4.5s ease-in-out infinite",
          }}
        >
          <span
            style={{
              ...mono,
              fontSize: 10,
              color: active || assistant.thinking ? BRAND : C.inkSoft,
            }}
          >
            {status}
          </span>
        </button>
      </div>

      <div style={{ ...mono, fontSize: 9, color: C.inkSoft, marginTop: 16, maxWidth: 360 }}>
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
          <span style={{ ...mono, fontSize: 8, color: BRAND }}>
            photo ready — ask your question out loud
          </span>
          <button type="button" onClick={vision.clearPending} style={ghost(9)}>
            ✕
          </button>
        </div>
      )}

      <VoiceCard {...voices} />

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
                fontSize: 8,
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
            ...mono,
            fontSize: 8,
            color: assistant.ambientListening ? BRAND : C.inkSoft,
            marginTop: 10,
          }}
        >
          {assistant.ambientListening
            ? `ambient on — say "${assistantName}" any time`
            : `ambient mode — say "${assistantName}" once she's listening`}
        </div>
      )}

      {!orbClean && (
        <div
          style={{
            ...mono,
            fontSize: 9,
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
            ...mono,
            fontSize: 9,
            color: C.inkSoft,
            marginTop: 22,
            maxWidth: 360,
            lineHeight: 1.8,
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
            ...mono,
            fontSize: 9,
            color: C.inkSoft,
            marginTop: 22,
            maxWidth: 360,
            lineHeight: 1.8,
          }}
        >
          {HELP}
        </div>
      )}

      {speech.micError === "blocked" && (
        <div style={{ ...mono, fontSize: 9, color: C.rec, marginTop: 12, maxWidth: 340 }}>
          microphone blocked in this environment — tap a chip below, she&apos;ll still talk
        </div>
      )}
      {assistant.note && (
        <div style={{ ...mono, fontSize: 9, color: C.ok, marginTop: 12, maxWidth: 340 }}>
          {assistant.note}
        </div>
      )}
      {speech.micError === "no-speech" && (
        <div style={{ ...mono, fontSize: 9, color: C.inkSoft, marginTop: 12 }}>
          didn&apos;t catch anything — tap the orb and try again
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
          <span style={{ ...mono, fontSize: 9, color: C.inkSoft }}>what should she call you?</span>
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
              fontSize: 9,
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
        <div style={{ ...mono, fontSize: 9, color: C.inkSoft, marginTop: 16, opacity: 0.7 }}>
          this browser has no speech recognition — tap an option, she&apos;ll still talk
        </div>
      )}
    </div>
  );
}
