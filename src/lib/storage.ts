/**
 * Persistence.
 *
 * Everything lives in localStorage under a namespaced key. Reads and writes are
 * wrapped so a locked-down browser (private mode, quota exceeded) degrades to
 * in-memory state instead of throwing into the UI.
 */

const PREFIX = "debrief:";

export const STORAGE_KEYS = {
  items: "debrief-items",
  books: "debrief-books",
  sessions: "debrief-sessions",
  links: "debrief-links",
  focus: "debrief-focus",
  exams: "debrief-exams",
  name: "debrief-name",
  theme: "debrief-theme",
  checkpoints: "debrief-checkpoints",
  orbClean: "debrief-orbclean",
  wakeWord: "debrief-wakeword",
  assistantName: "debrief-assistantname",
  voice: "debrief-voice",
  ttsEngine: "debrief-tts",
  fishVoice: "debrief-fish-voice",
  fishSpeed: "debrief-fish-speed",
  provider: "debrief-provider",
  compatPreset: "debrief-compat-preset",
  compatUrl: "debrief-compat-url",
  compatKey: "debrief-compat-key",
  compatModel: "debrief-compat-model",
  flagLog: "debrief-flaglog",
  lastBrief: "debrief-lastbrief",
  apiKey: "apikey",
} as const;

export type StorageKey = (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS];

export const readString = (key: StorageKey): string | null => {
  try {
    return localStorage.getItem(PREFIX + key);
  } catch {
    return null;
  }
};

/** Returns `false` when the write did not persist. */
export const writeString = (key: StorageKey, value: string): boolean => {
  try {
    localStorage.setItem(PREFIX + key, value);
    return true;
  } catch {
    return false;
  }
};

export const remove = (key: StorageKey): void => {
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    /* ignore */
  }
};

export const readJSON = <T>(key: StorageKey, fallback: T): T => {
  const raw = readString(key);
  if (raw == null) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
};

export const writeJSON = (key: StorageKey, value: unknown): boolean =>
  writeString(key, JSON.stringify(value));

// ---------------------------------------------------------------------------
// API key
// ---------------------------------------------------------------------------

/** The key entered in settings wins; a build-time key is the fallback for personal builds. */
export const getApiKey = (): string =>
  readString(STORAGE_KEYS.apiKey) ||
  (import.meta.env.VITE_ANTHROPIC_KEY as string | undefined) ||
  "";

export const saveApiKey = (value: string): void => {
  writeString(STORAGE_KEYS.apiKey, (value || "").trim());
};
