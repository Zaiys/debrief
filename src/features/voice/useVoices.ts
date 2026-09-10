import { useCallback, useEffect, useState } from "react";

import { isNativePlatform, isPremiumVoice, listAllVoices, pickVoice, speak } from "@/speech";
import type { DebriefStore } from "@/store/useDebriefStore";
import type { VoiceOption } from "@/types";

interface Args {
  store: DebriefStore;
  /** Re-list voices whenever this becomes true (the settings tab opening). */
  refreshTrigger: boolean;
}

export type Voices = ReturnType<typeof useVoices>;

const label = (v: SpeechSynthesisVoice) => {
  const hay = v.voiceURI + " " + v.name;
  if (/siri/i.test(hay)) return /siri/i.test(v.name) ? "" : " (Siri)";
  if (/premium/i.test(hay) && !/premium/i.test(v.name)) return " (Premium)";
  if (/enhanced/i.test(hay) && !/enhanced/i.test(v.name)) return " (Enhanced)";
  return "";
};

const isEnglish = (v: { lang: string }) => !!v.lang && v.lang.toLowerCase().startsWith("en");
const toOption = (v: SpeechSynthesisVoice): VoiceOption => ({
  voiceURI: v.voiceURI,
  name: v.name + label(v),
  lang: v.lang,
});

/** The voices the device offers, which one is selected, and the nudge toward a premium voice on iOS. */
export function useVoices({ store, refreshTrigger }: Args) {
  const { voiceURI, setVoiceURI, voiceCardDismissed, setVoiceCardDismissed } = store;
  const [list, setList] = useState<VoiceOption[]>([]);
  /** Whether the officer's replies are spoken aloud in the Debrief tab. */
  const [voiceOut, setVoiceOut] = useState(true);

  // Re-list on mount, whenever the engine announces a change, and whenever the
  // trigger flips (newly downloaded voices don't always announce themselves).
  useEffect(() => {
    let cancelled = false;
    const refresh = () => {
      listAllVoices()
        .then(({ web, bridged }) => {
          if (cancelled) return;
          setList([...web.filter(isEnglish).map(toOption), ...bridged.filter(isEnglish)]);
        })
        .catch(() => {});
    };
    refresh();
    try {
      window.speechSynthesis.addEventListener("voiceschanged", refresh);
    } catch {
      /* no synthesis */
    }
    return () => {
      cancelled = true;
      try {
        window.speechSynthesis.removeEventListener("voiceschanged", refresh);
      } catch {
        /* no synthesis */
      }
    };
  }, [refreshTrigger]);

  const premiumVoice = list.find(isPremiumVoice) || null;
  const selectedListed = list.find((v) => v.voiceURI === voiceURI) || null;
  const currentIsPremium = isPremiumVoice(pickVoice(voiceURI)) || isPremiumVoice(selectedListed);
  const showVoiceCard =
    isNativePlatform() &&
    list.length > 0 &&
    !voiceCardDismissed &&
    !currentIsPremium &&
    !premiumVoice;
  const showVoiceSwitch = isNativePlatform() && !!premiumVoice && !currentIsPremium;

  const switchToPremium = useCallback(() => {
    if (!premiumVoice) return;
    setVoiceURI(premiumVoice.voiceURI);
    speak("Much better. Thank you.", premiumVoice.voiceURI);
  }, [premiumVoice, setVoiceURI]);

  const openVoiceSettings = useCallback(async () => {
    // The deepest link iOS allows: the Accessibility scheme (fine on a personal
    // build), then the app's own settings page, then the written steps in the UI.
    try {
      const { AppLauncher } = await import("@capacitor/app-launcher");
      const r = await AppLauncher.openUrl({ url: "App-Prefs:ACCESSIBILITY" });
      if (!r || r.completed === false) await AppLauncher.openUrl({ url: "app-settings:" });
    } catch {
      try {
        window.location.href = "app-settings:";
      } catch {
        /* not available */
      }
    }
  }, []);

  const choose = useCallback(
    (uri: string, preview: string) => {
      setVoiceURI(uri);
      speak(preview, uri);
    },
    [setVoiceURI],
  );

  return {
    list,
    voiceURI,
    choose,
    voiceOut,
    setVoiceOut,
    premiumVoice,
    showVoiceCard,
    showVoiceSwitch,
    dismissVoiceCard: setVoiceCardDismissed,
    switchToPremium,
    openVoiceSettings,
  };
}
