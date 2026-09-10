import { useCallback, useState } from "react";

import { callClaude } from "@/api/client";
import { DECISION_CHECK_SYSTEM, MODELS } from "@/api/prompts";
import { useSpeech } from "@/speech";
import type { Item } from "@/types";

import { newDecision, newRawItem } from "../notes/items";

interface Args {
  items: Item[];
  persist: (next: Item[]) => void;
}

export type Capture = ReturnType<typeof useCapture>;

const CHECK_FAILED = "Couldn't review it — try again.";

/** Quick capture: raw dumps and decision-journal entries. */
export function useCapture({ items, persist }: Args) {
  const [text, setText] = useState("");
  const speech = useSpeech((t) => setText((p) => (p ? p + " " : "") + t.trim()));

  const addDump = useCallback(() => {
    const txt = text.trim();
    if (!txt) return;
    persist([newRawItem(txt), ...items]);
    setText("");
  }, [text, items, persist]);

  // --- decision journal ------------------------------------------------------
  const [decisionMode, setDecisionMode] = useState(false);
  const [expectation, setExpectation] = useState("");
  const [horizonDays, setHorizonDays] = useState(30);
  const [check, setCheck] = useState("");
  const [checking, setChecking] = useState(false);

  /** The checker flags weaknesses in the entry; it never rewrites it. */
  const checkDecision = useCallback(async () => {
    const txt = text.trim();
    const exp = expectation.trim();
    if (!txt || !exp || checking) return;
    setChecking(true);
    setCheck("");
    try {
      const out = await callClaude({
        model: MODELS.fast,
        max_tokens: 350,
        system: DECISION_CHECK_SYSTEM,
        messages: [
          {
            role: "user",
            content: `Decision: ${txt.slice(0, 400)}\nExpectation: ${exp.slice(0, 400)}\nFace it in: ${horizonDays} days`,
          },
        ],
      });
      setCheck(out.slice(0, 700) || CHECK_FAILED);
    } catch {
      setCheck(CHECK_FAILED);
    }
    setChecking(false);
  }, [text, expectation, horizonDays, checking]);

  const addDecision = useCallback(() => {
    const txt = text.trim();
    const exp = expectation.trim();
    if (!txt || !exp) return;
    persist([newDecision(txt, exp, horizonDays), ...items]);
    setText("");
    setExpectation("");
    setDecisionMode(false);
    setCheck("");
  }, [text, expectation, horizonDays, items, persist]);

  const clear = useCallback(() => setText(""), []);

  return {
    text,
    setText,
    speech,
    addDump,
    clear,
    decisionMode,
    setDecisionMode,
    expectation,
    setExpectation,
    horizonDays,
    setHorizonDays,
    check,
    checking,
    checkDecision,
    addDecision,
  };
}
