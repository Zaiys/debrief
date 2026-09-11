import type { Session, SupabaseClient } from "@supabase/supabase-js";

import { STORAGE_KEYS, getApiKey, readString, writeString } from "@/lib/storage";

/**
 * Where AI requests go and how they are authorised.
 *
 * Two modes: the user's own Anthropic key straight from the browser ("byok"),
 * or the hosted proxy — Supabase Edge Functions holding the operator's keys,
 * reached with the signed-in user's token ("hosted"). Hosted mode exists only
 * when the build carries a Supabase URL and publishable key.
 */

export type ProviderMode = "byok" | "hosted";

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? "";
const SUPABASE_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? "";

export const hostedAvailable = (): boolean => !!(SUPABASE_URL && SUPABASE_KEY);

/** Hosted when the build offers it and the user has not chosen otherwise. */
export const getProviderMode = (): ProviderMode => {
  if (!hostedAvailable()) return "byok";
  return readString(STORAGE_KEYS.provider) === "byok" ? "byok" : "hosted";
};

export const setProviderMode = (mode: ProviderMode): void => {
  writeString(STORAGE_KEYS.provider, mode);
};

/** Thrown before any network call when the current mode cannot authorise one. */
export class NoAccessError extends Error {
  readonly reason: "no-key" | "not-signed-in";
  constructor(reason: "no-key" | "not-signed-in") {
    super(
      reason === "no-key"
        ? "add your Anthropic API key under Settings → AI access"
        : "sign in under Settings → AI access to use the assistant",
    );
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
  /** Messages endpoint. */
  aiUrl: string;
  /** Speech endpoint, or null when this mode has none. */
  ttsUrl: string | null;
  headers: Record<string, string>;
}

const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";
const ANTHROPIC_VERSION = "2023-06-01";

/** Endpoint and headers for the current mode, or a `NoAccessError` explaining what is missing. */
export async function resolveAccess(): Promise<Access> {
  if (getProviderMode() === "hosted") {
    const session = await currentSession();
    if (!session) throw new NoAccessError("not-signed-in");
    return {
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
