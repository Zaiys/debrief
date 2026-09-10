import { getApiKey } from "@/lib/storage";
import type { ImagePayload, Role } from "@/types";

import { MODELS, VISION_SYSTEM, visualSystem, type DiagramPalette } from "./prompts";

const ENDPOINT = "https://api.anthropic.com/v1/messages";
const API_VERSION = "2023-06-01";

/** Thrown before any network call when no key is configured. */
export class NoApiKeyError extends Error {
  constructor() {
    super("no-key");
    this.name = "NoApiKeyError";
  }
}

export type MessageContent = string | ContentBlock[];

export interface TextBlock {
  type: "text";
  text: string;
}
export interface ImageBlock {
  type: "image";
  source: { type: "base64"; media_type: string; data: string };
}
export type ContentBlock = TextBlock | ImageBlock | { type: string; [k: string]: unknown };

export interface ApiMessage {
  role: Role;
  content: MessageContent;
}

export interface MessageRequest {
  model: string;
  max_tokens: number;
  system?: string;
  messages: ApiMessage[];
  tools?: ReadonlyArray<{ type: string; name: string }>;
}

interface MessageResponse {
  content?: ContentBlock[];
  stop_reason?: string;
}

const headers = () => ({
  "Content-Type": "application/json",
  "x-api-key": getApiKey(),
  "anthropic-version": API_VERSION,
  // The key belongs to the user and never leaves their device except to this endpoint.
  "anthropic-dangerous-direct-browser-access": "true",
});

const textOf = (blocks: ContentBlock[] | undefined): string =>
  (blocks ?? [])
    .filter((b): b is TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("\n")
    .trim();

/**
 * Send a request and return the reply text.
 *
 * A turn that uses web search can pause with tool-use blocks and no text; in
 * that case the partial assistant turn is appended and the request resumed,
 * up to a small number of rounds, so callers always receive prose.
 */
export async function callClaude(body: MessageRequest): Promise<string> {
  if (!getApiKey()) throw new NoApiKeyError();
  let messages = body.messages;
  for (let round = 0; round < 4; round++) {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({ ...body, messages }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const data = (await res.json()) as MessageResponse;
    const text = textOf(data.content);
    if (text) return text;
    if (!data.content || !data.content.length) return "";
    messages = [...messages, { role: "assistant", content: data.content }];
  }
  return "";
}

export interface StreamResult {
  text: string;
  stop: string;
}

declare global {
  interface Window {
    /** The original WebKit fetch, preserved by Capacitor when its HTTP plugin patches `fetch`. */
    CapacitorWebFetch?: typeof fetch;
  }
}

/**
 * Streaming variant of {@link callClaude}.
 *
 * Capacitor's patched `fetch` buffers whole responses, so streaming uses the
 * original WebKit fetch it preserves. Throws on any failure so the caller can
 * fall back to the buffered path.
 */
export async function callClaudeStream(
  body: MessageRequest,
  onText?: (soFar: string) => void,
): Promise<StreamResult> {
  if (!getApiKey()) throw new NoApiKeyError();
  const rawFetch = window.CapacitorWebFetch || window.fetch;
  const res = await rawFetch(ENDPOINT, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ ...body, stream: true }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
  if (!res.body || !res.body.getReader) throw new Error("no-stream");

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let text = "";
  let stop = "";

  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx: number;
    while ((idx = buffer.indexOf("\n\n")) >= 0) {
      const chunk = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);
      for (const line of chunk.split("\n")) {
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;
        let event: StreamEvent;
        try {
          event = JSON.parse(payload) as StreamEvent;
        } catch {
          continue;
        }
        if (event.type === "content_block_delta" && event.delta?.type === "text_delta") {
          text += event.delta.text ?? "";
          onText?.(text);
        } else if (event.type === "message_delta" && event.delta?.stop_reason) {
          stop = event.delta.stop_reason;
        } else if (event.type === "error") {
          throw new Error(event.error?.message || "stream error");
        }
      }
    }
  }
  return { text: text.trim(), stop };
}

interface StreamEvent {
  type: string;
  delta?: { type?: string; text?: string; stop_reason?: string };
  error?: { message?: string };
}

/**
 * Decode the `"say"` string out of a partially streamed JSON reply so speech
 * can start before the object closes. Returns what has arrived so far and
 * whether the closing quote has been seen.
 */
export const extractSay = (partialJson: string): { text: string; closed: boolean } => {
  const m = /"say"\s*:\s*"/.exec(partialJson);
  if (!m) return { text: "", closed: false };
  let i = m.index + m[0].length;
  let out = "";
  while (i < partialJson.length) {
    const ch = partialJson[i];
    if (ch === "\\") {
      const next = partialJson[i + 1];
      if (next === undefined) break; // escape not complete yet — wait for more
      if (next === "u") {
        const hex = partialJson.slice(i + 2, i + 6);
        if (hex.length < 4) break;
        out += String.fromCharCode(parseInt(hex, 16));
        i += 6;
        continue;
      }
      out += next === "n" ? "\n" : next === "t" ? " " : next;
      i += 2;
      continue;
    }
    if (ch === '"') return { text: out, closed: true };
    out += ch;
    i++;
  }
  return { text: out, closed: false };
};

/**
 * One image plus one question. The image travels with this request only —
 * it is never stored; only text the app chooses to keep (OCR → source) persists.
 */
export async function callClaudeVision(
  image: ImagePayload,
  question: string,
  opts: Partial<Pick<MessageRequest, "model" | "max_tokens" | "system">> = {},
): Promise<string> {
  return callClaude({
    model: opts.model || MODELS.capable,
    max_tokens: opts.max_tokens || 1200,
    system: opts.system || VISION_SYSTEM,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image",
            source: { type: "base64", media_type: image.mediaType, data: image.data },
          },
          { type: "text", text: question },
        ],
      },
    ],
  });
}

export async function callClaudeVisual(args: {
  topic: string;
  context: string;
  palette: DiagramPalette;
}): Promise<string> {
  return callClaude({
    model: MODELS.capable,
    max_tokens: 2500,
    system: visualSystem(args.palette),
    messages: [
      {
        role: "user",
        content: `Topic: ${String(args.topic || "").slice(0, 80)}\nWhat was just explained: ${String(args.context || "").slice(0, 1800)}`,
      },
    ],
  });
}

/** Pull the first JSON array out of a reply that may carry prose or fences around it. */
export const parseJsonArray = (text: string): unknown[] | null => {
  const cleaned = text.replace(/```json|```/g, "").trim();
  const start = cleaned.indexOf("[");
  const end = cleaned.lastIndexOf("]");
  if (start < 0 || end <= start) return null;
  try {
    const parsed: unknown = JSON.parse(cleaned.slice(start, end + 1));
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
};
