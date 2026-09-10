import { useCallback, useRef, useState } from "react";

import { callClaudeVisual } from "@/api/client";
import { parseAssistantReply } from "@/engine/assistant";
import { sanitizeSvg, svgToDataUrl } from "@/lib/svg";
import type { DebriefStore } from "@/store/useDebriefStore";
import { BRAND, paletteFor } from "@/theme";
import type { Domain, Visual } from "@/types";

import type { OrbVoice } from "./orbVoice";

export interface VisualOffer {
  domain: Domain;
  topic: string;
  context: string;
}

export interface TutorThread {
  topic: string;
  dumpId: number;
}

interface Args {
  store: Pick<DebriefStore, "items" | "persist" | "themeDark">;
  voice: OrbVoice;
  /** The tutor thread currently open, if any — learning-domain diagrams are allowed only inside one. */
  getTutorThread: () => TutorThread | null;
}

export type VisualDiagrams = ReturnType<typeof useVisual>;

/**
 * Model-drawn SVG scaffolds. In the learning domain they are allowed only
 * inside an active tutor thread, and the thread's note is marked so the student
 * knows to redraw the diagram from memory. The SVG is ephemeral — sanitised,
 * rendered through an <img>, never persisted.
 */
export function useVisual({ store, voice, getTutorThread }: Args) {
  const { items, persist, themeDark } = store;
  const offerRef = useRef<VisualOffer | null>(null);
  const [visual, setVisual] = useState<Visual | null>(null);
  const visualUrl = visual ? svgToDataUrl(visual.svg) : "";

  const close = useCallback(() => setVisual(null), []);
  /** Record (or clear) the model's offer to draw; it stands until the next utterance. */
  const setOffer = useCallback((offer: VisualOffer | null) => {
    offerRef.current = offer;
  }, []);
  /** Consume the standing offer, if any. */
  const takeOffer = useCallback((): VisualOffer | null => {
    const o = offerRef.current;
    offerRef.current = null;
    return o;
  }, []);

  const draw = useCallback(
    async (offer: VisualOffer) => {
      const thread = getTutorThread();
      if (offer.domain === "learning" && !thread) {
        voice.speakOnly("Let's keep this in words — ask me to teach it and I can draw it.");
        return;
      }
      voice.stopListening();
      voice.setThinking(true);
      let say: string;
      try {
        const palette = paletteFor(themeDark);
        const out = await callClaudeVisual({
          topic: offer.topic,
          context: offer.context,
          palette: { ink: palette.ink, line: palette.line, accent: BRAND },
        });
        const obj = parseAssistantReply(out) || { end: false };
        const clean = sanitizeSvg(String(obj.svg || ""));
        if (!clean) throw new Error("no clean svg");
        const caption = String(obj.caption || "Here it is.")
          .split(/(?<=[.!?])\s/)[0]
          .slice(0, 200);
        setVisual({ svg: clean, caption, domain: offer.domain, topic: offer.topic });
        if (offer.domain === "learning" && thread) {
          persist(items.map((i) => (i.id === thread.dumpId ? { ...i, visual: true } : i)));
        }
        say = caption;
      } catch {
        say = "I couldn't draw that one cleanly — let's stick to words.";
      }
      voice.setThinking(false);
      voice.showSay(say);
      voice.speakThenListen(say);
    },
    [getTutorThread, voice, themeDark, items, persist],
  );

  /** Export the diagram as a PNG via the share sheet, or download it. */
  const save = useCallback(async () => {
    if (!visual) return;
    try {
      const img = new Image();
      await new Promise<void>((res, rej) => {
        img.onload = () => res();
        img.onerror = () => rej(new Error("render failed"));
        img.src = visualUrl;
      });
      const vb = (visual.svg.match(/viewBox="([\d.\s-]+)"/) || [])[1];
      const [, , vw, vh] = vb ? vb.split(/\s+/).map(Number) : [0, 0, 640, 400];
      const W = 1280;
      const H = Math.round(W * ((vh || 400) / (vw || 640)));
      const canvas = document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      const g = canvas.getContext("2d");
      if (!g) throw new Error("canvas unavailable");
      g.fillStyle = paletteFor(themeDark).bg;
      g.fillRect(0, 0, W, H);
      g.drawImage(img, 0, 0, W, H);
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
      if (!blob) throw new Error("no blob");
      const name = `debrief-${
        String(visual.topic || "diagram")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .slice(0, 40) || "diagram"
      }.png`;
      const file = new File([blob], name, { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: visual.topic || "diagram" });
        return;
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } catch {
      voice.setNote("Couldn't save the image.");
    }
  }, [visual, visualUrl, themeDark, voice]);

  return { visual, visualUrl, draw, save, close, setOffer, takeOffer };
}
