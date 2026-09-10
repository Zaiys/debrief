import { describe, expect, it } from "vitest";

import type { AssistantReply } from "@/types";

import {
  ACTION_TYPES,
  MAX_ACTIONS,
  isCloser,
  isSummaryRequest,
  parseActions,
  parseAssistantReply,
} from "./assistant";

const reply = (partial: Record<string, unknown>): AssistantReply =>
  ({ end: false, ...partial }) as AssistantReply;

describe("parseAssistantReply — the assistant's JSON contract", () => {
  it("parses a full reply and passes fields through", () => {
    const r = parseAssistantReply('{"say":"Filed it.","mode":"chat","action":"none","end":true}');
    expect(r?.say).toBe("Filed it.");
    expect(r?.mode).toBe("chat");
    expect(r?.end).toBe(true);
  });

  it("end defaults to false when absent", () => {
    expect(parseAssistantReply('{"say":"Here you go.","mode":"chat","action":"none"}')?.end).toBe(
      false,
    );
  });

  it("end is strictly boolean — string/number truthy values do not close the loop", () => {
    expect(parseAssistantReply('{"say":"x","end":"true"}')?.end).toBe(false);
    expect(parseAssistantReply('{"say":"x","end":1}')?.end).toBe(false);
    expect(parseAssistantReply('{"say":"x","end":false}')?.end).toBe(false);
  });

  it("tolerates prose around the JSON, returns null when none exists", () => {
    expect(parseAssistantReply('Sure! {"say":"ok","end":true} hope that helps')?.end).toBe(true);
    expect(parseAssistantReply("no json here at all")).toBeNull();
    expect(parseAssistantReply('{"say": broken')).toBeNull();
  });
});

describe("parseActions — the multi-step action contract", () => {
  it("chain 1: research → link($last) → nudge($last, tomorrow)", () => {
    const { steps, errors } = parseActions(
      reply({
        say: "On it.",
        actions: [
          { type: "research", topic: "restorative justice" },
          { type: "link", from: "$last", to: "n123" },
          { type: "nudge", key: "$last", days: 1 },
        ],
      }),
    );
    expect(errors).toEqual([]);
    expect(steps).toEqual([
      { type: "research", topic: "restorative justice" },
      { type: "link", from: "$last", to: "n123" },
      { type: "nudge", key: "$last", days: 1 },
    ]);
  });

  it("chain 2: dump with link_key → timer (clamped) → open, defaults fill missing fields", () => {
    const { steps, errors } = parseActions(
      reply({
        actions: [
          {
            type: "dump",
            text: "Q: does deterrence scale with certainty or severity?",
            link_key: "n7",
          },
          { type: "timer", minutes: 999 },
          { type: "open", target: "focus" },
          { type: "nudge" },
        ],
      }),
    );
    expect(errors).toEqual([]);
    expect(steps[0]).toEqual({
      type: "dump",
      text: "Q: does deterrence scale with certainty or severity?",
      link_key: "n7",
    });
    expect(steps[1]).toEqual({ type: "timer", minutes: 120 }); // clamped to the max
    expect(steps[2]).toEqual({ type: "open", target: "focus" });
    expect(steps[3]).toEqual({ type: "nudge", key: "$last", days: 1 }); // defaults
  });

  it("chain 3: legacy single action still works; over-long chains are truncated with a report", () => {
    const legacy = parseActions(
      reply({ action: "dump", dump_text: "spacing effect beats massing", link_key: "" }),
    );
    expect(legacy.steps).toEqual([
      { type: "dump", text: "spacing effect beats massing", link_key: "" },
    ]);
    const five = parseActions(
      reply({ actions: Array.from({ length: 5 }, (_, i) => ({ type: "timer", minutes: 10 + i })) }),
    );
    expect(five.steps).toHaveLength(MAX_ACTIONS);
    expect(five.errors).toEqual([`only the first ${MAX_ACTIONS} steps run`]);
  });

  it("malformed: unknown types, missing fields, non-list actions → dropped and reported, never guessed", () => {
    const bad = parseActions(
      reply({
        actions: [
          { type: "summarise", topic: "chapter 3" }, // not in the vocabulary — cannot be smuggled
          { type: "research" }, // no topic
          { type: "open", target: "settings" }, // unknown screen
          { type: "link" }, // nothing to link to
        ],
      }),
    );
    expect(bad.steps).toEqual([]);
    expect(bad.errors).toEqual([
      "step 1: unknown action",
      "step 2: no research topic",
      "step 3: unknown screen",
      "step 4: nothing to link to",
    ]);
    expect(parseActions(reply({ actions: "research x" })).steps).toEqual([]);
    expect(parseActions(reply({ actions: "research x" })).errors).toContain(
      "actions was not a list",
    );
    expect(parseActions(null).errors).toEqual(["no reply"]);
    expect(ACTION_TYPES as readonly string[]).not.toContain("summarise");
  });
});

describe("isSummaryRequest — vision summary guard", () => {
  it("catches summarise-my-slide phrasings", () => {
    [
      "summarise this slide",
      "can you summarize it for me",
      "tldr of this page",
      "give me the gist",
      "what does this say",
      "explain this slide to me",
      "read it out",
      "what's on this slide",
    ].forEach((q) => expect(isSummaryRequest(q)).toBe(true));
  });

  it("lets genuine questions and tutor asks through", () => {
    [
      "what should I look at in this diagram",
      "is the arrow showing inhibition or activation",
      "explain this diagram to me",
      "which of these is the independent variable",
      "what plant is this",
    ].forEach((q) => expect(isSummaryRequest(q)).toBe(false));
  });
});

describe("isCloser — natural end-of-conversation phrases", () => {
  it("recognises common sign-offs", () => {
    ["thanks", "ok that's all", "bye for now", "I'm sorted", "all good", "cheers"].forEach((t) =>
      expect(isCloser(t.toLowerCase())).toBe(true),
    );
  });
  it("does not close on messages that carry a request", () => {
    ["all good so far, but explain the second part again", "no, I meant the other formula"].forEach(
      (t) => expect(isCloser(t.toLowerCase())).toBe(false),
    );
  });
});
