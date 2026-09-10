export { NativeSpeech, isNativePlatform } from "./native";
export type { NativeVoice } from "./native";
export { END_OF_SPEECH_SILENCE_MS, useSpeech } from "./recognition";
export type { MicError, SpeechController } from "./recognition";
export {
  interruptSpeech,
  isBargeIn,
  isBridgedVoice,
  isPassiveListening,
  isTtsActive,
  setBargeIn,
  setPassiveListening,
  setTtsListener,
} from "./state";
export {
  createSpeechStream,
  isPremiumVoice,
  listAllVoices,
  pickVoice,
  speak,
  speakThen,
} from "./synthesis";
export type { SpeechStream, VoiceInventory } from "./synthesis";
