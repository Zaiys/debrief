import { useCallback, useEffect, useRef, useState } from "react";

import { getWakeName, interruptSpeech, isPassiveListening } from "./state";

export type MicError = "" | "blocked" | "no-speech" | "error";

export interface SpeechController {
  listening: boolean;
  /** The interim segment the engine is still revising; committed text goes to `onFinal`. */
  interim: string;
  supported: boolean;
  micError: MicError;
  toggle: () => void;
  start: () => Promise<void>;
  stop: () => void;
}

const recognitionCtor = () =>
  typeof window === "undefined"
    ? undefined
    : window.SpeechRecognition || window.webkitSpeechRecognition;

/**
 * Speech recognition for one input, through the browser's Web Speech API.
 * `onFinal` receives committed text with a trailing space.
 */
export function useSpeech(onFinal: (text: string) => void): SpeechController {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [supported] = useState(() => !!recognitionCtor());
  const [micError, setMicError] = useState<MicError>("");
  const recRef = useRef<WebSpeechRecognition | null>(null);
  const activeRef = useRef(false);
  const permRef = useRef(false);
  const onFinalRef = useRef(onFinal);
  useEffect(() => {
    onFinalRef.current = onFinal;
  }, [onFinal]);

  useEffect(() => {
    const Ctor = recognitionCtor();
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
    // Opening the mic ends whatever the app was saying, so it never hears itself.
    interruptSpeech();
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
    try {
      recRef.current?.stop();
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
