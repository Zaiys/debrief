import { createClient } from "jsr:@supabase/supabase-js@2";

import { CORS_HEADERS, callerFrom, env, isAllowed, jsonError, preflight } from "../_shared/http.ts";

/**
 * Hosted access to the Anthropic Messages API.
 *
 * The app sends the same request body it would send to Anthropic directly;
 * this function checks the caller's daily budget, forwards the request with
 * the server's key, and streams the reply back untouched. Nothing about the
 * conversation is stored — only token counts, for the budget.
 */

const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";
const ANTHROPIC_VERSION = "2023-06-01";

/** The only models the hosted path will pay for. Mirrors `MODELS` in the app. */
const ALLOWED_MODELS = new Set(["claude-haiku-4-5", "claude-sonnet-4-6"]);
const MAX_OUTPUT_TOKENS = 4000;
const MAX_BODY_BYTES = 400_000;

interface MessageRequest {
  model: string;
  max_tokens: number;
  system?: string;
  messages: unknown[];
  tools?: unknown[];
  stream?: boolean;
}

const admin = () =>
  createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false },
  });

/** Usage counters appear in `message_start` (input) and `message_delta` (output). */
const USAGE_RE = /"(input_tokens|output_tokens)"\s*:\s*(\d+)/g;

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return jsonError(405, "POST only");

  const caller = callerFrom(req);
  if (!caller) return jsonError(401, "sign in first");
  if (!isAllowed(caller)) return jsonError(403, "this account is not on the allow-list");
  const uid = caller.id;

  const raw = await req.text();
  if (raw.length > MAX_BODY_BYTES) return jsonError(413, "request too large");
  let body: MessageRequest;
  try {
    body = JSON.parse(raw) as MessageRequest;
  } catch {
    return jsonError(400, "bad json");
  }
  if (!ALLOWED_MODELS.has(body.model)) return jsonError(400, "model not allowed");
  if (!Array.isArray(body.messages) || !body.messages.length) return jsonError(400, "no messages");
  body.max_tokens = Math.min(Number(body.max_tokens) || 1000, MAX_OUTPUT_TOKENS);

  const db = admin();
  const { data: allowed, error: budgetErr } = await db.rpc("consume_ai_request", { uid });
  if (budgetErr) return jsonError(500, "budget check failed");
  if (!allowed) return jsonError(429, "daily budget reached — try again tomorrow");

  const upstream = await fetch(ANTHROPIC_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": env("ANTHROPIC_API_KEY"),
      "anthropic-version": ANTHROPIC_VERSION,
    },
    body: JSON.stringify(body),
  });

  if (!upstream.ok || !upstream.body) {
    const detail = await upstream.text().catch(() => "");
    return jsonError(upstream.status, detail.slice(0, 300) || "upstream error");
  }

  // Pass the bytes through untouched while scanning them for usage counters,
  // so the budget reflects what was actually spent once the reply is complete.
  let inputTokens = 0;
  let outputTokens = 0;
  const decoder = new TextDecoder();
  const scan = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      controller.enqueue(chunk);
      const text = decoder.decode(chunk, { stream: true });
      for (const m of text.matchAll(USAGE_RE)) {
        if (m[1] === "input_tokens") inputTokens = Math.max(inputTokens, Number(m[2]));
        else outputTokens = Math.max(outputTokens, Number(m[2]));
      }
    },
    async flush() {
      await db
        .rpc("record_ai_usage", { uid, input_tokens: inputTokens, output_tokens: outputTokens })
        .then(() => {});
    },
  });

  return new Response(upstream.body.pipeThrough(scan), {
    status: 200,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": upstream.headers.get("content-type") ?? "application/json",
      "Cache-Control": "no-store",
    },
  });
});
