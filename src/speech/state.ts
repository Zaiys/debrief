/**
 * Module-level speech state shared between recognition and synthesis.
 *
 * Recognition must know when the app is speaking (so it never hears itself),
 * whether barge-in is allowed, and whether it is in passive wake-word mode.
 * Synthesis owns the "currently speaking" flag and the supersede hook that
 * lets a new utterance or a user interruption cancel the previous one.
 */

let ttsActive = false;
let ttsListener: ((active: boolean) => void) | null = null;

export const isTtsActive = () => ttsActive;
export const setTtsActive = (v: boolean) => {
  ttsActive = v;
  ttsListener?.(v);
};
/** The app registers a state setter here so the UI can show a speaking indicator. */
export const setTtsListener = (fn: ((active: boolean) => void) | null) => {
  ttsListener = fn;
};

/**
 * Barge-in (experimental): keep recognition open while speaking, relying on
 * iOS voice-processing echo cancellation; user speech supersedes playback.
 * Default off — the mute-while-speaking guard stays unless the user opts in.
 */
let bargeIn = false;
export const setBargeIn = (v: boolean) => {
  bargeIn = !!v;
};
export const isBargeIn = () => bargeIn;

/**
 * Passive (wake-word) mode: recognition runs, but partial results are only
 * scanned for the assistant's name and otherwise discarded unbuffered.
 */
let passiveMode = false;
let wakeName = "";
export const setPassiveListening = (on: boolean, name?: string) => {
  passiveMode = !!on;
  wakeName = (name || "").trim().toLowerCase();
};
export const isPassiveListening = () => passiveMode;
export const getWakeName = () => wakeName;

/** Cancels the current utterance or stream, if any. Installed by synthesis. */
let supersede: (() => void) | null = null;
export const setSupersede = (fn: (() => void) | null) => {
  supersede = fn;
};
export const interruptSpeech = () => {
  supersede?.();
};

/** Voice identifiers only the native synthesiser can play. */
export let bridgeVoiceIds = new Set<string>();
export const setBridgeVoiceIds = (ids: Set<string>) => {
  bridgeVoiceIds = ids;
};
export const isBridgedVoice = (uri: string) => bridgeVoiceIds.has(uri);
