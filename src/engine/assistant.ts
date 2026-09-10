import type { ActionStep, AssistantReply, OpenTarget } from "@/types";

/**
 * Parse the assistant's JSON reply. Returns null when no object is present.
 * `end` is strict: anything but boolean `true` — absent, "true", 1 — is false,
 * so a model hiccup can never close the conversation loop.
 */
export const parseAssistantReply = (out: string): AssistantReply | null => {
  const start = out.indexOf("{");
  const end = out.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const obj = JSON.parse(out.slice(start, end + 1)) as Record<string, unknown>;
    return { ...obj, end: obj.end === true } as AssistantReply;
  } catch {
    return null;
  }
};

/** The assistant's action vocabulary — existing app capabilities only. No step can produce content for the student. */
export const ACTION_TYPES = ["dump", "research", "link", "nudge", "timer", "open"] as const;
export const OPEN_TARGETS: readonly OpenTarget[] = [
  "dump",
  "focus",
  "rebuild",
  "debrief",
  "library",
  "books",
  "map",
  "review",
  "stats",
];
export const MAX_ACTIONS = 4;

const clampInt = (v: unknown, lo: number, hi: number, fallback: number) => {
  const n = parseInt(String(v), 10);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
};

export interface ParsedActions {
  steps: ActionStep[];
  errors: string[];
}

type RawAction = Record<string, unknown>;

/**
 * Validate the reply's `actions` array (or synthesise one from the legacy
 * single `action` / `dump_text` shape). Invalid steps are dropped and
 * reported, never guessed at.
 */
export const parseActions = (obj: AssistantReply | null | undefined): ParsedActions => {
  const steps: ActionStep[] = [];
  const errors: string[] = [];
  if (!obj || typeof obj !== "object") return { steps, errors: ["no reply"] };

  let raw: RawAction[] = Array.isArray(obj.actions) ? (obj.actions as RawAction[]) : [];
  if (!raw.length && obj.action === "dump" && obj.dump_text) {
    raw = [{ type: "dump", text: obj.dump_text, link_key: obj.link_key }];
  }
  if (!Array.isArray(obj.actions) && obj.actions !== undefined)
    errors.push("actions was not a list");
  if (raw.length > MAX_ACTIONS) {
    errors.push(`only the first ${MAX_ACTIONS} steps run`);
    raw = raw.slice(0, MAX_ACTIONS);
  }

  raw.forEach((a, i) => {
    const n = i + 1;
    const type = a && typeof a === "object" ? a.type : undefined;
    if (!ACTION_TYPES.includes(type as (typeof ACTION_TYPES)[number])) {
      errors.push(`step ${n}: unknown action`);
      return;
    }
    switch (type) {
      case "dump": {
        const text = String(a.text || "").trim();
        if (text.length < 4) {
          errors.push(`step ${n}: nothing to file`);
          return;
        }
        steps.push({
          type,
          text: text.slice(0, 500),
          link_key: a.link_key ? String(a.link_key) : "",
        });
        return;
      }
      case "research": {
        const topic = String(a.topic || "").trim();
        if (!topic) {
          errors.push(`step ${n}: no research topic`);
          return;
        }
        steps.push({ type, topic: topic.slice(0, 120) });
        return;
      }
      case "link": {
        const to = String(a.to || "").trim();
        if (!to) {
          errors.push(`step ${n}: nothing to link to`);
          return;
        }
        steps.push({ type, from: String(a.from || "$last").trim(), to });
        return;
      }
      case "nudge":
        steps.push({
          type,
          key: String(a.key || "$last").trim(),
          days: clampInt(a.days, 1, 60, 1),
        });
        return;
      case "timer":
        steps.push({ type, minutes: clampInt(a.minutes, 5, 120, 25) });
        return;
      case "open": {
        const target = String(a.target || "").trim() as OpenTarget;
        if (!OPEN_TARGETS.includes(target)) {
          errors.push(`step ${n}: unknown screen`);
          return;
        }
        steps.push({ type, target });
        return;
      }
    }
  });
  return { steps, errors };
};

/** Spoken confirmation after a chain has run. */
export const confirmChain = (results: string[], failures: string[]): string => {
  let s = results.length ? "Done — " + results.join(", ") + "." : "";
  if (failures.length) s += (s ? " " : "") + "Couldn't: " + failures.join("; ") + ".";
  return s;
};

/**
 * Vision guard: a request to have study material summarised or explained is
 * never honoured — the material is filed as a source instead. Enforced by the
 * app regardless of what the model replies.
 */
export const isSummaryRequest = (q: string | null | undefined): boolean =>
  /\b(summari[sz]e|sum (?:this|it) up|tl;?dr|give me the gist|what does (?:this|it|the slide|the page) say|read (?:this|it|the slide) (?:out|to me)|explain (?:this|the) (?:slide|page|photo|image|picture)(?: for me| to me)?|what'?s on (?:this|the) slide)\b/i.test(
    q || "",
  );

/** Did the user explicitly ask for something to be remembered? Gates filing in the life domain. */
export const askedToRemember = (t: string | null | undefined): boolean =>
  /\b(remember|remind|note (?:this|that|it|down)|dump|save (?:this|that|it)|file (?:this|that|it)|keep (?:this|that))\b/i.test(
    t || "",
  );

/** Natural closers that end a voice conversation without a round-trip to the model. */
export const isCloser = (t: string): boolean =>
  /^(?:ok(?:ay)?[,.! ]+)?(?:stop|done|i'?m done|that'?s (?:all|it|everything)|no thanks?|no,? thank you|nothing else|thank you(?: so| very)?(?: much)?|thanks(?: a lot| so much| very much)?|many thanks|perfect[,.! ]*thanks?|great[,.! ]*thanks?|awesome[,.! ]*thanks?|cheers|goodbye|bye(?: for now)?|see you(?: later| tomorrow)?|good night|all(?: is)? good|we'?re (?:done|finished)|(?:no,? )?i'?m (?:good|okay|ok|fine|sorted|all set)|all set)[.!,]*$/.test(
    t,
  );

export const isAffirmative = (t: string): boolean =>
  /^(?:yes|yeah|yep|sure|please|go on|show me|ok(?:ay)?|do it|yes please|go ahead)\b/.test(t);
