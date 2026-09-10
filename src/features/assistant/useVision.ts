import { useCallback, useRef, useState } from "react";

import { callClaudeVision } from "@/api/client";
import { isSummaryRequest, parseAssistantReply } from "@/engine/assistant";
import { fileToImage } from "@/lib/image";
import type { DebriefStore } from "@/store/useDebriefStore";
import type { ImagePayload, Item } from "@/types";

import { attachSource, newRawItem } from "../notes/items";
import type { OrbVoice } from "./orbVoice";

interface Args {
  store: Pick<DebriefStore, "items" | "persist" | "setSaveNote">;
  voice: OrbVoice;
  /** Register a tutor-mode question against a topic (the app files the thread, never the model). */
  recordTutorAsk: (topic: string, userText: string) => void;
}

export type Vision = ReturnType<typeof useVision>;

interface Filed {
  title: string;
  created: boolean;
}

/**
 * Snap & ask. Diagrams get pointers; slides and pages are transcribed verbatim
 * into a note's sources — never summarised, whatever the model says. The image
 * lives in memory for one request and is never stored.
 */
export function useVision({ store, voice, recordTutorAsk }: Args) {
  const { items, persist, setSaveNote } = store;

  // Orb path: a photo waiting for its spoken question.
  const [pendingImage, setPendingImage] = useState<ImagePayload | null>(null);
  const pendingRef = useRef<ImagePayload | null>(null);

  // Capture-panel path.
  const [snapImage, setSnapImage] = useState<ImagePayload | null>(null);
  const [snapQuestion, setSnapQuestion] = useState("");
  const [snapTarget, setSnapTarget] = useState("");
  const [snapBusy, setSnapBusy] = useState(false);
  const [snapResult, setSnapResult] = useState("");

  const fileSlideSource = useCallback(
    (ocr: string, topic: string | undefined, targetId?: string): Filed | null => {
      const text = String(ocr || "").trim();
      if (text.length < 20) return null;
      let target: Item | null = targetId
        ? items.find((i) => i.id === Number(targetId)) || null
        : null;
      if (!target && topic) {
        const lt = String(topic).toLowerCase();
        target =
          items.find(
            (i) => i.status !== "decision" && i.text.split("\n")[0].toLowerCase().includes(lt),
          ) || null;
      }
      const src = {
        name: `slide — ${new Date().toLocaleDateString()}`,
        text: text.slice(0, 20_000),
      };
      if (target) {
        persist(items.map((i) => (i.id === target!.id ? attachSource(i, src) : i)));
        return { title: target.text.split("\n")[0].slice(0, 40), created: false };
      }
      const title =
        String(topic || "Slide")
          .trim()
          .slice(0, 80) || "Slide";
      persist([newRawItem(title, { sources: [src], checkpointPending: true }), ...items]);
      return { title: title.slice(0, 40), created: true };
    },
    [items, persist],
  );

  const visionTurn = useCallback(
    async (
      question: string,
      image: ImagePayload,
      opts: { voice?: boolean; targetId?: string } = {},
    ) => {
      const q = (question || "").trim() || "What should I look at here?";
      if (opts.voice) {
        voice.stopListening();
        voice.setThinking(true);
        voice.setNote("");
      } else {
        setSnapBusy(true);
      }
      let say: string;
      try {
        const out = await callClaudeVision(image, q);
        const obj = parseAssistantReply(out) || { end: false };
        const learning = obj.domain !== "life";
        const slide = learning && (obj.kind === "slide" || isSummaryRequest(q));
        say = String(obj.say || "").slice(0, obj.mode === "tutor" ? 2000 : learning ? 600 : 900);
        let filed: Filed | null = null;
        if (learning && obj.ocr) filed = fileSlideSource(obj.ocr, obj.topic, opts.targetId);
        if (slide) {
          // App-enforced: study material is filed, never summarised.
          say = filed
            ? `That one's for your sources, not for me to summarise — I've filed the slide's text into ${filed.created ? "a new note, " : "your note "}${filed.title}. Rebuild it from memory when you're ready.`
            : "That's study material — I don't summarise it, and I couldn't read enough text to file it. Try a sharper, closer shot.";
        } else if (learning && obj.mode === "tutor" && obj.topic) {
          recordTutorAsk(obj.topic, q); // a tutor thread from a diagram, same guardrail
          if (filed) say += ` I've also filed the visible text into ${filed.title}.`;
        } else if (learning && filed) {
          say += ` The visible text is filed under ${filed.title}.`;
        }
      } catch (e) {
        say = "Couldn't read that image — try again.";
        if (opts.voice) voice.setNote("err: " + (e instanceof Error ? e.message : String(e)));
      }
      // The image is dropped here — never stored.
      if (opts.voice) {
        voice.setThinking(false);
        voice.showSay(say);
        voice.speakThenListen(say);
      } else {
        setSnapBusy(false);
        setSnapResult(say);
        setSnapImage(null);
        setSnapQuestion("");
      }
    },
    [voice, fileSlideSource, recordTutorAsk],
  );

  // --- orb: photo first, question by voice --------------------------------------------
  const pickForOrb = useCallback(
    async (file: File) => {
      try {
        const img = await fileToImage(file);
        pendingRef.current = img;
        setPendingImage(img);
        voice.stopListening();
        voice.speakThenListen("Got it. What's your question?");
      } catch {
        voice.setNote("Couldn't read that photo.");
      }
    },
    [voice],
  );
  const clearPending = useCallback(() => {
    pendingRef.current = null;
    setPendingImage(null);
  }, []);
  /** If a photo is waiting, this utterance is its question. Returns whether it was consumed. */
  const consumePendingWith = useCallback(
    (utterance: string): boolean => {
      const img = pendingRef.current;
      if (!img) return false;
      clearPending();
      void visionTurn(utterance, img, { voice: true });
      return true;
    },
    [clearPending, visionTurn],
  );

  // --- capture panel ---------------------------------------------------------------------
  const pickForSnap = useCallback(
    async (file: File) => {
      try {
        setSnapImage(await fileToImage(file));
        setSnapResult("");
      } catch {
        setSaveNote("Couldn't read that photo.");
      }
    },
    [setSaveNote],
  );
  const askSnap = useCallback(() => {
    if (snapImage && !snapBusy) void visionTurn(snapQuestion, snapImage, { targetId: snapTarget });
  }, [snapImage, snapBusy, snapQuestion, snapTarget, visionTurn]);
  const clearSnap = useCallback(() => {
    setSnapImage(null);
    setSnapQuestion("");
    setSnapResult("");
    setSnapTarget("");
  }, []);

  return {
    pendingImage,
    pickForOrb,
    clearPending,
    consumePendingWith,
    snapImage,
    snapQuestion,
    setSnapQuestion,
    snapTarget,
    setSnapTarget,
    snapBusy,
    snapResult,
    pickForSnap,
    askSnap,
    clearSnap,
  };
}
