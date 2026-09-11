import { SECTION_IDS, type Navigation } from "@/app/useNavigation";
import type { Vision } from "@/features/assistant/useVision";
import type { Capture } from "@/features/capture/useCapture";
import { researchLinksFor } from "@/features/notes/items";
import { topicOf } from "@/lib/keys";
import { BRAND, C, mono } from "@/theme";
import type { Item } from "@/types";

import { Eyebrow, FilePicker, MicButton } from "../ui/atoms";
import {
  card,
  chip,
  chipSolid,
  chipTint,
  ghost,
  hintLabel,
  quote,
  solid,
  textarea,
} from "../ui/styles";

interface Props {
  capture: Capture;
  vision: Vision;
  items: Item[];
  nav: Navigation;
  onRebuild: (id: number) => void;
  onDebrief: (item: Item) => void;
  onRemove: (item: Item) => void;
}

const HORIZONS: ReadonlyArray<[number, string]> = [
  [7, "1w"],
  [30, "1m"],
  [90, "3m"],
  [180, "6m"],
];

/** Quick capture, the decision journal, snap & ask, and the inbox of recent captures. */
export function CapturePanel({
  capture,
  vision,
  items,
  nav,
  onRebuild,
  onDebrief,
  onRemove,
}: Props) {
  const rawCount = items.filter((i) => i.status === "raw").length;
  return (
    <section id={SECTION_IDS.capture} style={{ order: 3, marginTop: 28 }}>
      <Eyebrow>Quick capture — no organising, no formatting</Eyebrow>
      <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
        <textarea
          id={SECTION_IDS.captureBox}
          value={capture.text + (capture.speech.interim ? " " + capture.speech.interim : "")}
          onChange={(e) => capture.setText(e.target.value)}
          placeholder="Lecture point, article, idea, thing you just looked up…"
          aria-label="Quick capture"
          rows={3}
          style={textarea}
        />
        <MicButton
          listening={capture.speech.listening}
          supported={capture.speech.supported}
          onClick={capture.speech.toggle}
        />
        <FilePicker
          accept="image/*"
          capture="environment"
          onFile={(f) => void vision.pickForSnap(f)}
          title="Snap a diagram or slide and ask about it"
          style={{
            width: 44,
            height: 44,
            borderRadius: "50%",
            border: `2px solid ${vision.snapImage ? BRAND : C.ink}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
            flexShrink: 0,
            fontSize: 18,
            background: C.card,
          }}
        >
          📷
        </FilePicker>
      </div>

      {(vision.snapImage || vision.snapResult) && <SnapPanel vision={vision} items={items} />}

      {capture.decisionMode && (
        <div style={{ ...card, marginTop: 10, padding: "10px 12px" }}>
          <div style={{ ...mono, fontSize: 11, color: C.inkSoft, marginBottom: 6 }}>
            the box above = the decision &amp; situation. below = your honest prediction:
          </div>
          <textarea
            value={capture.expectation}
            onChange={(e) => capture.setExpectation(e.target.value)}
            rows={2}
            placeholder="What do you expect to happen, and why?"
            aria-label="Expected outcome"
            style={{
              width: "100%",
              border: `1px solid ${C.line}`,
              borderRadius: 6,
              padding: "8px 10px",
              fontSize: 14,
              background: C.bg,
              color: C.ink,
            }}
          />
          {capture.check && (
            <div style={{ ...quote, marginTop: 8 }}>
              {capture.check}
              <div style={hintLabel}>she flags — you fix. edit above, then log it.</div>
            </div>
          )}
          <div
            style={{
              display: "flex",
              gap: 6,
              marginTop: 8,
              alignItems: "center",
              flexWrap: "wrap",
            }}
          >
            <button
              type="button"
              onClick={() => void capture.checkDecision()}
              disabled={capture.checking}
              style={{ ...chipTint(9), cursor: capture.checking ? "wait" : "pointer" }}
            >
              {capture.checking ? "reviewing…" : "⚖ check it first"}
            </button>
            <span style={{ ...mono, fontSize: 11, color: C.inkSoft }}>face it in:</span>
            {HORIZONS.map(([d, l]) => {
              const on = capture.horizonDays === d;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => capture.setHorizonDays(d)}
                  style={chip({
                    color: on ? C.accent : C.line,
                    bg: on ? C.accentSoft : "transparent",
                    fg: on ? C.accent : C.inkSoft,
                    size: 9,
                    padding: "5px 10px",
                    radius: 999,
                  })}
                >
                  {l}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div
        style={{ display: "flex", gap: 8, marginTop: 10, alignItems: "center", flexWrap: "wrap" }}
      >
        {!capture.decisionMode ? (
          <>
            <button type="button" onClick={capture.addDump} style={solid()}>
              Dump it
            </button>
            <button
              type="button"
              onClick={() => capture.setDecisionMode(true)}
              style={chip({ color: C.line, fg: C.inkSoft, padding: "10px 14px", radius: 8 })}
            >
              ⚖ log a decision
            </button>
          </>
        ) : (
          <>
            <button type="button" onClick={capture.addDecision} style={solid(C.ink, C.bg)}>
              Log decision — face it in{" "}
              {capture.horizonDays < 30
                ? capture.horizonDays + "d"
                : Math.round(capture.horizonDays / 30) + "m"}
            </button>
            <button type="button" onClick={() => capture.setDecisionMode(false)} style={ghost(10)}>
              cancel
            </button>
          </>
        )}
      </div>

      <div style={{ marginTop: 28 }}>
        <Eyebrow>{items.length === 0 ? "Inbox empty" : `Inbox — ${rawCount} to rebuild`}</Eyebrow>
        {items.length === 0 && (
          <p style={{ color: C.inkSoft, fontSize: 14 }}>
            Everything you dump lands here, saved between sessions. Rebuild items when you&apos;re
            ready — that&apos;s where the learning happens.
          </p>
        )}
        {items.slice(0, 4).map((i) => (
          <div
            key={i.id}
            style={{
              ...card,
              borderLeft: `4px solid ${i.status === "rebuilt" ? C.ok : C.accent}`,
              marginBottom: 10,
            }}
          >
            <div style={{ fontSize: 14, whiteSpace: "pre-wrap" }}>{i.text}</div>
            <div
              style={{
                display: "flex",
                gap: 8,
                marginTop: 10,
                flexWrap: "wrap",
                alignItems: "center",
              }}
            >
              <span
                style={{ ...mono, fontSize: 11, color: i.status === "rebuilt" ? C.ok : C.inkSoft }}
              >
                {i.status === "rebuilt" ? "✓ rebuilt" : "raw — research it, then rebuild"}
              </span>
              {i.status !== "rebuilt" &&
                researchLinksFor(topicOf(i.text).slice(0, 90)).map(([label, url]) => (
                  <a
                    key={label}
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      ...chip({ color: C.line, fg: C.inkSoft, size: 9, padding: "5px 10px" }),
                      textDecoration: "none",
                    }}
                  >
                    {label}
                  </a>
                ))}
              <button
                type="button"
                onClick={() => onRebuild(i.id)}
                style={chip({ color: C.ink, padding: "5px 10px" })}
              >
                {i.status === "rebuilt" ? "Rebuild again" : "Rebuild"}
              </button>
              <button type="button" onClick={() => onDebrief(i)} style={chipTint(10, "5px 10px")}>
                Debrief me on this
              </button>
              <button
                type="button"
                onClick={() => onRemove(i)}
                style={{ ...ghost(10), padding: "5px 10px" }}
              >
                remove
              </button>
            </div>
          </div>
        ))}
        {items.length > 4 && (
          <button
            type="button"
            onClick={() => nav.goToLibrary("notes")}
            style={{ ...ghost(10, C.accent), padding: "4px 0" }}
          >
            view all {items.length} in Library →
          </button>
        )}
      </div>
    </section>
  );
}

function SnapPanel({ vision, items }: { vision: Vision; items: Item[] }) {
  return (
    <div style={{ ...card, marginTop: 10, padding: "10px 12px" }}>
      <Eyebrow color={C.accent}>
        Snap &amp; ask — diagrams get pointers, slides get filed as sources, never summarised
      </Eyebrow>
      {vision.snapImage && (
        <div style={{ display: "flex", gap: 10, alignItems: "flex-start", flexWrap: "wrap" }}>
          <img
            src={vision.snapImage.preview}
            alt=""
            style={{
              width: 84,
              height: 84,
              objectFit: "cover",
              borderRadius: 6,
              border: `1px solid ${C.line}`,
              flexShrink: 0,
            }}
          />
          <div style={{ flex: 1, minWidth: 200 }}>
            <input
              value={vision.snapQuestion}
              onChange={(e) => vision.setSnapQuestion(e.target.value)}
              placeholder="Your question — or 'file this slide'"
              aria-label="Question about the photo"
              onKeyDown={(e) => {
                if (e.key === "Enter") vision.askSnap();
              }}
              style={{
                width: "100%",
                border: `1px solid ${C.line}`,
                borderRadius: 6,
                padding: "8px 10px",
                fontSize: 14,
                background: C.bg,
                color: C.ink,
              }}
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
              <span style={{ ...mono, fontSize: 11, color: C.inkSoft }}>slide text files to:</span>
              <select
                value={vision.snapTarget}
                onChange={(e) => vision.setSnapTarget(e.target.value)}
                aria-label="Note to file slide text into"
                style={{
                  ...mono,
                  fontSize: 11,
                  padding: "5px 8px",
                  border: `1px solid ${C.line}`,
                  borderRadius: 6,
                  background: C.bg,
                  color: C.ink,
                  maxWidth: 200,
                }}
              >
                <option value="">best-matching note, or a new one</option>
                {items
                  .filter((i) => i.status !== "decision")
                  .slice(0, 40)
                  .map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.text.split("\n")[0].slice(0, 40)}
                    </option>
                  ))}
              </select>
              <button
                type="button"
                onClick={vision.askSnap}
                disabled={vision.snapBusy}
                style={{
                  ...chipSolid(9, "6px 12px"),
                  cursor: vision.snapBusy ? "wait" : "pointer",
                }}
              >
                {vision.snapBusy ? "looking…" : "ask"}
              </button>
              <button type="button" onClick={vision.clearSnap} style={ghost(9)}>
                ✕
              </button>
            </div>
          </div>
        </div>
      )}
      {vision.snapResult && (
        <div style={{ ...quote, marginTop: 8 }}>
          {vision.snapResult}
          <div style={hintLabel}>the photo itself isn&apos;t kept — only slide text you file</div>
          {!vision.snapImage && (
            <button
              type="button"
              onClick={vision.clearSnap}
              style={{ ...ghost(9), padding: "4px 0" }}
            >
              close
            </button>
          )}
        </div>
      )}
    </div>
  );
}
