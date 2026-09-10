import type { PluginListenerHandle } from "@capacitor/core";
import { useCallback, useEffect, useRef, useState } from "react";

import { NativeSpeech, isNativePlatform } from "./native";
import { getWakeName, interruptSpeech, isBargeIn, isPassiveListening, isTtsActive } from "./state";

/** Native end-of-speech: stop automatically after this much silence once the user has said something. */
export const END_OF_SPEECH_SILENCE_MS = 1800;

export type MicError = "" | "blocked" | "no-speech" | "error";

export interface SpeechController {
  listening: boolean;
  /** Live transcript while listening (native: cumulative; web: current interim segment). */
  interim: string;
  supported: boolean;
  micError: MicError;
  toggle: () => void;
  start: () => Promise<void> | void;
  stop: () => void;
}

/**
 * The Capacitor plugin is a singleton whose events broadcast to every listener.
 * Only the hook instance that started the current session (the owner) may
 * consume them — otherwise one utterance would land in every consumer's
 * transcript (assistant speech leaking into the capture box, and so on).
 */
let nativeOwner: object | null = null;

interface NativeHandle {
  native: true;
  token: object;
  commit: () => void;
}
type Recognizer = NativeHandle | WebSpeechRecognition;
const isNative = (r: Recognizer): r is NativeHandle => "native" in r && r.native === true;

/**
 * Speech recognition for one input.
 *
 * Routes through the native plugin inside the iOS app (WKWebView has no Web
 * Speech recognition) and through `webkitSpeechRecognition` in browsers.
 * `onFinal` receives committed text with a trailing space.
 */
export function useSpeech(onFinal: (text: string) => void): SpeechController {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [supported, setSupported] = useState(
    () => isNativePlatform() || !!(window.SpeechRecognition || window.webkitSpeechRecognition),
  );
  const [micError, setMicError] = useState<MicError>("");
  const recRef = useRef<Recognizer | null>(null);
  const activeRef = useRef(false);
  const permRef = useRef(false);
  const nativeTextRef = useRef("");
  const onFinalRef = useRef(onFinal);
  useEffect(() => {
    onFinalRef.current = onFinal;
  }, [onFinal]);

  useEffect(() => {
    if (isNativePlatform()) {
      // iOS partialResults carry the cumulative transcript, so it lives in
      // `interim` while listening and commits once on stop. Intentional stops
      // (tap or silence timeout) and plugin teardown noise never set micError.
      let disposed = false;
      let silenceTimer: ReturnType<typeof setTimeout> | undefined;
      const token = {};

      const commit = () => {
        clearTimeout(silenceTimer);
        if (nativeOwner === token) nativeOwner = null;
        activeRef.current = false;
        setListening(false);
        setInterim("");
        const t = nativeTextRef.current.trim();
        nativeTextRef.current = "";
        if (t) onFinalRef.current(t + " ");
      };
      const armSilence = () => {
        clearTimeout(silenceTimer);
        silenceTimer = setTimeout(() => {
          NativeSpeech.stop().then(commit, commit);
        }, END_OF_SPEECH_SILENCE_MS);
      };

      NativeSpeech.available()
        .then(({ available }) => {
          if (!disposed && !available) setSupported(false);
        })
        .catch(() => {
          if (!disposed) setSupported(false);
        });

      const subs: PluginListenerHandle[] = [];
      const track = (p: Promise<PluginListenerHandle>) => {
        p.then((h) => subs.push(h)).catch(() => {});
      };

      track(
        NativeSpeech.addListener("partialResults", ({ matches }) => {
          if (disposed || nativeOwner !== token) return; // not our session
          const t = matches && matches[0];
          if (isTtsActive()) {
            if (!isBargeIn()) return; // default: muted while the app talks
            // barge-in: a real utterance (2+ words) over playback stops it immediately
            if (!(typeof t === "string" && t.trim().split(/\s+/).length >= 2)) return;
            interruptSpeech();
          }
          if (isPassiveListening()) {
            const wake = getWakeName();
            if (typeof t === "string" && wake && t.toLowerCase().includes(wake)) {
              nativeTextRef.current = t; // wake: commit right now, no silence wait
              NativeSpeech.stop().then(commit, commit);
            } else {
              nativeTextRef.current = ""; // discard, unbuffered
            }
            return;
          }
          if (typeof t === "string") {
            nativeTextRef.current = t;
            setInterim(t);
            if (t.trim() && activeRef.current) armSilence();
          }
        }),
      );
      track(
        NativeSpeech.addListener("listeningState", ({ status }) => {
          if (disposed || nativeOwner !== token) return;
          if (status === "started") {
            activeRef.current = true;
            setListening(true);
            setMicError("");
          } else if (status === "stopped" && activeRef.current) {
            commit();
          }
        }),
      );

      recRef.current = { native: true, commit, token };
      return () => {
        disposed = true;
        clearTimeout(silenceTimer);
        if (nativeOwner === token) {
          nativeOwner = null;
          NativeSpeech.stop().catch(() => {});
        }
        // Remove only this instance's listeners; removeAllListeners would detach every other instance too.
        subs.forEach((h) => h.remove().catch(() => {}));
      };
    }

    const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Ctor) return; // `supported` already reflects this
    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = "en-GB";
    rec.onresult = (e) => {
      let fin = "";
      let inter = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) fin += t + " ";
        else inter += t;
      }
      if (isPassiveListening()) {
        const heard = (fin + " " + inter).toLowerCase();
        const wake = getWakeName();
        if (wake && heard.includes(wake)) onFinalRef.current(fin || inter);
        return; // everything else discarded, unbuffered
      }
      if (fin) onFinalRef.current(fin);
      setInterim(inter);
    };
    rec.onstart = () => {
      activeRef.current = true;
      setListening(true);
      setMicError("");
    };
    rec.onend = () => {
      activeRef.current = false;
      setListening(false);
      setInterim("");
    };
    rec.onerror = (e) => {
      activeRef.current = false;
      setListening(false);
      setInterim("");
      const code = e && e.error;
      if (code === "aborted") return; // intentional stop
      if (code === "not-allowed" || code === "service-not-allowed" || code === "audio-capture") {
        setMicError("blocked");
      } else if (code === "no-speech") {
        setMicError("no-speech");
      } else {
        setMicError("error");
      }
    };
    recRef.current = rec;
    return () => {
      try {
        rec.stop();
      } catch {
        /* already stopped */
      }
    };
  }, []);

  const start = useCallback(async () => {
    const rec = recRef.current;
    if (!rec || activeRef.current) return;
    if (!(isBargeIn() && isTtsActive())) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        /* no synthesis */
      }
      if (isNative(rec)) NativeSpeech.stopNative().catch(() => {});
    }
    if (isNative(rec)) {
      try {
        if (!permRef.current) {
          const perm = await NativeSpeech.requestPermissions();
          if (perm && perm.speechRecognition !== "granted") {
            setMicError("blocked");
            return;
          }
          permRef.current = true;
        }
        nativeTextRef.current = "";
        setInterim("");
        nativeOwner = rec.token; // claim the singleton session for this instance
        await NativeSpeech.start({
          language: "en-GB",
          maxResults: 1,
          partialResults: true,
          popup: false,
          voiceProcessing: isBargeIn(),
        });
        activeRef.current = true;
        setListening(true);
        setMicError("");
      } catch (err) {
        // Real permission failures set "blocked"; teardown races are ignored.
        if (nativeOwner === rec.token) nativeOwner = null;
        activeRef.current = false;
        setListening(false);
        const msg = err instanceof Error ? err.message : "";
        if (/ongoing/i.test(msg)) return; // previous session still tearing down
        setMicError(/denied|missing permission/i.test(msg) ? "blocked" : "error");
      }
      return;
    }
    if (!permRef.current) {
      try {
        if (navigator.mediaDevices?.getUserMedia) {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          stream.getTracks().forEach((tr) => tr.stop());
        }
        permRef.current = true;
      } catch {
        setMicError("blocked");
        return;
      }
    }
    try {
      rec.start();
    } catch {
      /* already started */
    }
  }, []);

  const stop = useCallback(() => {
    const rec = recRef.current;
    if (!rec) return;
    if (isNative(rec)) {
      if (nativeOwner !== rec.token) return; // never stop another instance's session
      NativeSpeech.stop().then(rec.commit, rec.commit);
      return;
    }
    try {
      rec.stop();
    } catch {
      /* already stopped */
    }
  }, []);

  const toggle = useCallback(() => {
    if (activeRef.current) stop();
    else void start();
  }, [start, stop]);

  return { listening, interim, supported, micError, toggle, start, stop };
}
