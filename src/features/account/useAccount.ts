import { useCallback, useEffect, useState } from "react";

import { callClaude } from "@/api/client";
import {
  compatReady,
  getCompatConfig,
  getProviderMode,
  hostedAvailable,
  saveCompatConfig,
  setProviderMode,
  supabase,
  type CompatConfig,
  type ProviderMode,
} from "@/api/provider";
import { getApiKey, saveApiKey } from "@/lib/storage";

export type Account = ReturnType<typeof useAccount>;

export type SignInStatus = "idle" | "sending" | "sent" | "verifying" | "error";

/**
 * Hosted-mode sign-in and the choice between hosted access and the user's own
 * key. In a build without Supabase configured this reduces to `mode: "byok"`
 * and does nothing else.
 */
export function useAccount() {
  const available = hostedAvailable();
  const [mode, setModeState] = useState<ProviderMode>(getProviderMode);
  const [email, setEmail] = useState<string | null>(null);
  const [status, setStatus] = useState<SignInStatus>("idle");
  const [error, setError] = useState("");
  const [keyPresent, setKeyPresent] = useState(() => !!getApiKey());
  const [compat, setCompatState] = useState<CompatConfig>(getCompatConfig);
  const [compatTest, setCompatTest] = useState<{
    status: "idle" | "testing" | "ok" | "error";
    detail: string;
  }>({
    status: "idle",
    detail: "",
  });

  useEffect(() => {
    if (!available) return;
    let unsubscribe = () => {};
    let cancelled = false;
    supabase()
      .then((sb) => {
        if (cancelled) return;
        sb.auth.getSession().then(({ data }) => {
          if (!cancelled) setEmail(data.session?.user.email ?? null);
        });
        const { data } = sb.auth.onAuthStateChange((_event, session) => {
          setEmail(session?.user.email ?? null);
        });
        unsubscribe = () => data.subscription.unsubscribe();
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [available]);

  const setMode = useCallback((m: ProviderMode) => {
    setProviderMode(m);
    setModeState(m);
  }, []);

  /** Email a sign-in link (and, when the project's template includes one, a code). */
  const sendLink = useCallback(async (address: string) => {
    const to = address.trim().toLowerCase();
    if (!to) return;
    setStatus("sending");
    setError("");
    try {
      const sb = await supabase();
      const { error: err } = await sb.auth.signInWithOtp({
        email: to,
        options: { emailRedirectTo: window.location.origin + window.location.pathname },
      });
      if (err) throw err;
      setStatus("sent");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setStatus("error");
    }
  }, []);

  const verifyCode = useCallback(async (address: string, code: string) => {
    const token = code.replace(/\D/g, "");
    if (!token) return;
    setStatus("verifying");
    setError("");
    try {
      const sb = await supabase();
      const { error: err } = await sb.auth.verifyOtp({
        email: address.trim().toLowerCase(),
        token,
        type: "email",
      });
      if (err) throw err;
      setStatus("idle");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setStatus("error");
    }
  }, []);

  /** Store the user's own Anthropic key (empty clears it). */
  const saveKey = useCallback((value: string) => {
    saveApiKey(value);
    setKeyPresent(!!getApiKey());
  }, []);

  /** Update the free-provider settings; persisted immediately. */
  const setCompat = useCallback((patch: Partial<CompatConfig>) => {
    setCompatState((prev) => {
      const next = { ...prev, ...patch };
      saveCompatConfig(next);
      return next;
    });
    setCompatTest({ status: "idle", detail: "" });
  }, []);

  /** One tiny request to the configured provider, so a wrong key or model shows up here, not mid-debrief. */
  const testCompat = useCallback(async () => {
    setCompatTest({ status: "testing", detail: "" });
    try {
      const reply = await callClaude({
        model: "",
        max_tokens: 20,
        messages: [{ role: "user", content: "Reply with the single word OK." }],
      });
      setCompatTest({ status: "ok", detail: reply.slice(0, 40) || "(empty reply)" });
    } catch (e) {
      setCompatTest({ status: "error", detail: e instanceof Error ? e.message : String(e) });
    }
  }, []);

  const signOut = useCallback(async () => {
    try {
      const sb = await supabase();
      await sb.auth.signOut();
    } catch {
      /* already signed out */
    }
    setStatus("idle");
  }, []);

  const signedIn = !!email;
  /** Whether the current mode can make an AI request right now. */
  const ready = mode === "hosted" ? signedIn : mode === "compat" ? compatReady(compat) : keyPresent;

  return {
    available,
    mode,
    setMode,
    /** The signed-in user's email, or null. */
    email,
    signedIn,
    keyPresent,
    saveKey,
    compat,
    setCompat,
    compatTest,
    testCompat,
    ready,
    status,
    error,
    sendLink,
    verifyCode,
    signOut,
  };
}
