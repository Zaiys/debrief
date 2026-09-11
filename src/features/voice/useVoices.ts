import { useCallback, useEffect, useState } from "react";

import {
  browserEngine,
  configureSpeech,
  fishEngine,
  listBrowserVoices,
  setFishOptions,
  speak,
  type TtsEngineId,
} from "@/speech";
import type { DebriefStore } from "@/store/useDebriefStore";
import type { VoiceOption } from "@/types";

import type { Account } from "../account/useAccount";

interface Args {
  store: DebriefStore;
  account: Pick<Account, "available" | "mode" | "signedIn">;
  /** Re-list voices whenever this becomes true (the settings tab opening). */
  refreshTrigger: boolean;
}

export type Voices = ReturnType<typeof useVoices>;

const isEnglish = (v: { lang: string }) => !!v.lang && v.lang.toLowerCase().startsWith("en");
const toOption = (v: SpeechSynthesisVoice): VoiceOption => ({
  id: v.voiceURI,
  name: v.name,
  lang: v.lang,
});

/**
 * Which voice speaks, and the hand-off from persisted settings to the speech
 * layer — so every caller of `speak` gets the configured engine and voice
 * without threading them through.
 *
 * The hosted Fish Audio voice is used whenever it can be (hosted mode, signed
 * in) unless the user has pinned the browser voice; the browser voice is the
 * fallback everywhere else.
 */
export function useVoices({ store, account, refreshTrigger }: Args) {
  const { voiceURI, setVoiceURI, ttsEngine, fishVoiceId, fishSpeed } = store;
  const [list, setList] = useState<VoiceOption[]>([]);
  /** Whether the officer's replies are spoken aloud in the Debrief tab. */
  const [voiceOut, setVoiceOut] = useState(true);

  const fishReady = account.available && account.mode === "hosted" && account.signedIn;
  const engine: TtsEngineId = ttsEngine === "browser" || !fishReady ? "browser" : "fish";

  useEffect(() => {
    setFishOptions({ speed: fishSpeed });
    configureSpeech(
      engine === "fish"
        ? { engine: fishEngine, voice: fishVoiceId }
        : { engine: browserEngine, voice: voiceURI },
    );
  }, [engine, voiceURI, fishVoiceId, fishSpeed]);

  // Re-list on mount, whenever the engine announces a change, and whenever the
  // trigger flips (newly installed voices don't always announce themselves).
  useEffect(() => {
    const refresh = () => setList(listBrowserVoices().filter(isEnglish).map(toOption));
    refresh();
    try {
      window.speechSynthesis.addEventListener("voiceschanged", refresh);
    } catch {
      /* no synthesis */
    }
    return () => {
      try {
        window.speechSynthesis.removeEventListener("voiceschanged", refresh);
      } catch {
        /* no synthesis */
      }
    };
  }, [refreshTrigger]);

  /** Pick a browser voice and hear it. */
  const choose = useCallback(
    (id: string, preview: string) => {
      setVoiceURI(id);
      if (engine === "browser") speak(preview, { voice: id });
    },
    [setVoiceURI, engine],
  );

  /** Hear the current voice, whichever engine that is. */
  const preview = useCallback((text: string) => speak(text), []);

  return {
    /** The engine actually speaking right now. */
    engine,
    /** Whether the hosted voice can be used (hosted mode and signed in). */
    fishReady,
    list,
    voiceId: voiceURI,
    choose,
    preview,
    voiceOut,
    setVoiceOut,
  };
}
