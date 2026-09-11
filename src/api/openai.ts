import type { ContentBlock, MessageRequest } from "./client";

/**
 * Translation between the app's Anthropic-shaped requests and the
 * OpenAI-compatible chat format most other providers speak (Gemini, Groq,
 * Mistral, OpenRouter, Ollama…). Pure functions, so the streaming decoder
 * can be tested without a network.
 */

type OpenAIPart =
  { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };

interface OpenAIMessage {
  role: "system" | "user" | "assistant";
  content: string | OpenAIPart[];
}

export interface OpenAIRequest {
  model: string;
  messages: OpenAIMessage[];
  max_tokens: number;
  stream?: boolean;
}

const toParts = (blocks: ContentBlock[]): OpenAIPart[] =>
  blocks.flatMap((b): OpenAIPart[] => {
    if (b.type === "text") return [{ type: "text", text: (b as { text: string }).text }];
    if (b.type === "image") {
      const { source } = b as { source: { media_type: string; data: string } };
      return [
        {
          type: "image_url",
          image_url: { url: `data:${source.media_type};base64,${source.data}` },
        },
      ];
    }
    // Tool-use and tool-result blocks have no equivalent here; the text around them is what matters.
    return [];
  });

/**
 * Build the chat-completions body. The system prompt becomes the first
 * message; Anthropic-only extras (web search tools) are dropped, since the
 * model that would use them is not on the other end.
 */
export const toOpenAIRequest = (
  req: MessageRequest,
  model: string,
  stream = false,
): OpenAIRequest => {
  const messages: OpenAIMessage[] = [];
  if (req.system) messages.push({ role: "system", content: req.system });
  for (const m of req.messages) {
    if (typeof m.content === "string") {
      messages.push({ role: m.role, content: m.content });
      continue;
    }
    const parts = toParts(m.content);
    if (!parts.length) continue;
    messages.push({
      role: m.role,
      content: parts.every((p) => p.type === "text")
        ? parts.map((p) => (p as { text: string }).text).join("\n")
        : parts,
    });
  }
  return { model, messages, max_tokens: req.max_tokens, ...(stream ? { stream: true } : {}) };
};

interface Completion {
  choices?: Array<{ message?: { content?: string | null }; finish_reason?: string | null }>;
  error?: { message?: string };
}

/** The reply text of a non-streamed completion. */
export const textFromCompletion = (data: Completion): string => {
  if (data.error?.message) throw new Error(data.error.message);
  return (data.choices?.[0]?.message?.content ?? "").trim();
};

interface StreamChunk {
  choices?: Array<{ delta?: { content?: string | null }; finish_reason?: string | null }>;
  error?: { message?: string };
}

/** One `data:` payload of a streamed completion → the text it adds and any finish reason. */
export const decodeStreamChunk = (payload: string): { text: string; stop: string } | null => {
  if (!payload || payload === "[DONE]") return null;
  let chunk: StreamChunk;
  try {
    chunk = JSON.parse(payload) as StreamChunk;
  } catch {
    return null;
  }
  if (chunk.error?.message) throw new Error(chunk.error.message);
  const choice = chunk.choices?.[0];
  return { text: choice?.delta?.content ?? "", stop: choice?.finish_reason ?? "" };
};

/** Providers known to accept requests straight from a browser, with sensible defaults. */
export interface CompatPreset {
  id: string;
  name: string;
  baseUrl: string;
  model: string;
  /** Where to get a key. */
  keyUrl: string;
  note: string;
}

export const COMPAT_PRESETS: readonly CompatPreset[] = [
  {
    id: "gemini",
    name: "Google AI Studio (Gemini)",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    model: "gemini-3.8-flash",
    keyUrl: "https://aistudio.google.com/apikey",
    note: "Free tier: about 15 requests a minute, 1,500 a day. Understands photos. Google may use free-tier prompts to improve its models, except for users in the UK, EU and EEA.",
  },
  {
    id: "groq",
    name: "Groq (Llama)",
    baseUrl: "https://api.groq.com/openai/v1",
    model: "llama-3.3-70b-versatile",
    keyUrl: "https://console.groq.com/keys",
    note: "Free tier, very fast, no training on your data. Text only — snap-and-ask needs a vision model.",
  },
  {
    id: "ollama",
    name: "Ollama on this computer",
    baseUrl: "http://localhost:11434/v1",
    model: "llama3.1",
    keyUrl: "https://ollama.com",
    note: "Runs a model locally; any key works. Start Ollama with OLLAMA_ORIGINS set to this site's address so the browser may call it.",
  },
  {
    id: "custom",
    name: "Custom OpenAI-compatible",
    baseUrl: "",
    model: "",
    keyUrl: "",
    note: "Any endpoint that speaks the chat-completions format and allows browser requests.",
  },
];

export const presetById = (id: string): CompatPreset | undefined =>
  COMPAT_PRESETS.find((p) => p.id === id);
