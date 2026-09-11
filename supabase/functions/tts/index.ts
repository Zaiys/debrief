import { createClient } from "jsr:@supabase/supabase-js@2";

import { CORS_HEADERS, callerFrom, env, isAllowed, jsonError, preflight } from "../_shared/http.ts";

/**
 * Hosted text-to-speech through Fish Audio.
 *
 * One sentence in, audio bytes out. The app streams a reply sentence by
 * sentence, so requests are short and many; the daily budget is in bytes of
 * text. The Fish key never reaches the browser.
 */

const FISH_URL = "https://api.fish.audio/v1/tts";
const MAX_TEXT_BYTES = 1200;
const FORMATS = new Set(["mp3", "wav", "pcm", "opus"]);

interface TtsRequest {
  text: string;
  /** A Fish library voice (reference id). Falls back to FISH_VOICE_ID, then the account default. */
  voice?: string;
  /** 0.5 – 2.0 */
  speed?: number;
  format?: string;
}

const admin = () =>
  createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false },
  });

const contentTypeFor = (format: string) =>
  format === "mp3"
    ? "audio/mpeg"
    : format === "wav"
      ? "audio/wav"
      : format === "opus"
        ? "audio/opus"
        : "audio/pcm";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return jsonError(405, "POST only");

  const caller = callerFrom(req);
  if (!caller) return jsonError(401, "sign in first");
  if (!isAllowed(caller)) return jsonError(403, "this account is not on the allow-list");
  const uid = caller.id;

  let body: TtsRequest;
  try {
    body = (await req.json()) as TtsRequest;
  } catch {
    return jsonError(400, "bad json");
  }
  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (!text) return jsonError(400, "no text");
  const nbytes = new TextEncoder().encode(text).length;
  if (nbytes > MAX_TEXT_BYTES) return jsonError(413, "text too long");
  const format = FORMATS.has(body.format ?? "") ? (body.format as string) : "mp3";
  const speed = Math.min(2, Math.max(0.5, Number(body.speed) || 1));
  const voice =
    (typeof body.voice === "string" && body.voice.trim()) || Deno.env.get("FISH_VOICE_ID") || "";

  const db = admin();
  const { data: allowed, error: budgetErr } = await db.rpc("consume_tts_bytes", { uid, nbytes });
  if (budgetErr) return jsonError(500, "budget check failed");
  if (!allowed) return jsonError(429, "daily speech budget reached");

  const payload: Record<string, unknown> = {
    text,
    format,
    latency: "balanced",
    ...(format === "pcm" ? { sample_rate: 44100 } : {}),
    ...(speed !== 1 ? { prosody: { speed } } : {}),
  };
  if (voice) payload.reference_id = voice;

  const upstream = await fetch(FISH_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env("FISH_API_KEY")}`,
      "Content-Type": "application/json",
      // Selects the tier. s2.1-pro-free while Fish keeps it open; s2.1-pro otherwise.
      model: Deno.env.get("FISH_MODEL") || "s2.1-pro-free",
    },
    body: JSON.stringify(payload),
  });

  if (!upstream.ok || !upstream.body) {
    const detail = await upstream.text().catch(() => "");
    return jsonError(upstream.status, detail.slice(0, 300) || "speech synthesis failed");
  }

  return new Response(upstream.body, {
    status: 200,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": contentTypeFor(format),
      "Cache-Control": "no-store",
    },
  });
});
