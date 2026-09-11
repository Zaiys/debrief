import type { Session, SupabaseClient } from "@supabase/supabase-js";

import { STORAGE_KEYS, getApiKey, readString, writeString } from "@/lib/storage";

import { presetById } from "./openai";

/**
 * Where AI requests go and how they are authorised.
 *
 * Three modes: the user's own Anthropic key straight from the browser
 * ("byok"); the hosted proxy — Supabase Edge Functions holding the operator's
 * keys, reached with the signed-in user's token ("hosted"); or any
 * OpenAI-compatible provider the user has a key for ("compat"), which is how
 * the free tiers of Gemini, Groq and friends plug in. Hosted mode exists only
 * when the build carries a Supabase URL and publishable key.
 */

export type ProviderMode = "byok" | "hosted" | "compat";

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? "";
const SUPABASE_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? "";

export const hostedAvailable = (): boolean => !!(SUPABASE_URL && SUPABASE_KEY);

/**
 * The stored choice when there is one. Otherwise: hosted when the build offers
 * it, the user's Claude key when one is already saved, and the free provider
 * for everyone else — the route a new user is most likely to take.
 */
export const getProviderMode = (): ProviderMode => {
  const stored = readString(STORAGE_KEYS.provider);
  if (stored === "compat" || stored === "byok") return stored;
  if (hostedAvailable()) return "hosted";
  return getApiKey() ? "byok" : "compat";
};

export const setProviderMode = (mode: ProviderMode): void => {
  writeString(STORAGE_KEYS.provider, mode);
};

/** The OpenAI-compatible provider the user configured, if any. */
export interface CompatConfig {
  preset: string;
  baseUrl: string;
  key: string;
  model: string;
}

/** Stored values win; anything never set falls back to the preset's defaults. */
export const getCompatConfig = (): CompatConfig => {
  const preset = readString(STORAGE_KEYS.compatPreset) ?? "gemini";
  const defaults = presetById(preset);
  return {
    preset,
    baseUrl: (readString(STORAGE_KEYS.compatUrl) ?? defaults?.baseUrl ?? "")
      .trim()
      .replace(/\/+$/, ""),
    key: (readString(STORAGE_KEYS.compatKey) ?? "").trim(),
    model: (readString(STORAGE_KEYS.compatModel) ?? defaults?.model ?? "").trim(),
  };
};

export const saveCompatConfig = (cfg: CompatConfig): void => {
  writeString(STORAGE_KEYS.compatPreset, cfg.preset);
  writeString(STORAGE_KEYS.compatUrl, cfg.baseUrl.trim().replace(/\/+$/, ""));
  writeString(STORAGE_KEYS.compatKey, cfg.key.trim());
  writeString(STORAGE_KEYS.compatModel, cfg.model.trim());
};

export const compatReady = (cfg: CompatConfig = getCompatConfig()): boolean =>
  !!(cfg.baseUrl && cfg.key && cfg.model);

export type NoAccessReason = "no-key" | "not-signed-in" | "compat-incomplete";

const NO_ACCESS_MESSAGE: Record<NoAccessReason, string> = {
  "no-key": "add your Anthropic API key under Settings → AI access",
  "not-signed-in": "sign in under Settings → AI access to use the assistant",
  "compat-incomplete":
    "finish the free provider under Settings → AI access (address, key and model)",
};

/** Thrown before any network call when the current mode cannot authorise one. */
export class NoAccessError extends Error {
  readonly reason: NoAccessReason;
  constructor(reason: NoAccessReason) {
    super(NO_ACCESS_MESSAGE[reason]);
    this.name = "NoAccessError";
    this.reason = reason;
  }
}

// ---------------------------------------------------------------------------
// Supabase client (loaded on first use so BYOK builds never pay for it)
// ---------------------------------------------------------------------------

let clientPromise: Promise<SupabaseClient> | null = null;

export const supabase = (): Promise<SupabaseClient> => {
  if (!hostedAvailable()) return Promise.reject(new Error("hosted mode is not configured"));
  clientPromise ??= import("@supabase/supabase-js").then(({ createClient }) =>
    createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    }),
  );
  return clientPromise;
};

export const currentSession = async (): Promise<Session | null> => {
  if (!hostedAvailable()) return null;
  const sb = await supabase();
  const { data } = await sb.auth.getSession();
  return data.session;
};

// ---------------------------------------------------------------------------
// Resolved access for one request
// ---------------------------------------------------------------------------

export interface Access {
  /** Which wire format the endpoint speaks. */
  kind: "anthropic" | "openai";
  /** Messages (or chat-completions) endpoint. */
  aiUrl: string;
  /** Speech endpoint, or null when this mode has none. */
  ttsUrl: string | null;
  headers: Record<string, string>;
  /** For OpenAI-compatible providers: the one model every request uses. */
  model?: string;
}

const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";
const ANTHROPIC_VERSION = "2023-06-01";

/** Endpoint and headers for the current mode, or a `NoAccessError` explaining what is missing. */
export async function resolveAccess(): Promise<Access> {
  const mode = getProviderMode();
  if (mode === "compat") {
    const cfg = getCompatConfig();
    if (!compatReady(cfg)) throw new NoAccessError("compat-incomplete");
    return {
      kind: "openai",
      aiUrl: `${cfg.baseUrl}/chat/completions`,
      ttsUrl: null,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.key}` },
      model: cfg.model,
    };
  }
  if (mode === "hosted") {
    const session = await currentSession();
    if (!session) throw new NoAccessError("not-signed-in");
    return {
      kind: "anthropic",
      aiUrl: `${SUPABASE_URL}/functions/v1/ai`,
      ttsUrl: `${SUPABASE_URL}/functions/v1/tts`,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
        apikey: SUPABASE_KEY,
      },
    };
  }
  const key = getApiKey();
  if (!key) throw new NoAccessError("no-key");
  return {
    kind: "anthropic",
    aiUrl: ANTHROPIC_URL,
    ttsUrl: null,
    headers: {
      "Content-Type": "application/json",
      "x-api-key": key,
      "anthropic-version": ANTHROPIC_VERSION,
      // The key belongs to the user and never leaves their device except to this endpoint.
      "anthropic-dangerous-direct-browser-access": "true",
    },
  };
}

/** Whether a hosted voice can be requested right now (hosted mode and signed in). */
export const hostedVoiceReady = async (): Promise<boolean> => {
  if (getProviderMode() !== "hosted") return false;
  return !!(await currentSession());
};
