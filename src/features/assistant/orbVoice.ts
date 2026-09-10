/**
 * The small surface the assistant's sub-features (vision, visuals, lookups)
 * use to talk and listen through the orb without owning its state.
 */
export interface OrbVoice {
  /** Speak, then reopen the mic. */
  speakThenListen: (text: string) => void;
  /** Speak and leave the mic closed. */
  speakOnly: (text: string) => void;
  stopListening: () => void;
  setThinking: (v: boolean) => void;
  /** Show the reply text under the orb (no-op in clean mode). */
  showSay: (text: string) => void;
  setNote: (text: string) => void;
}
