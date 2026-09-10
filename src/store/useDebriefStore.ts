import { useCallback, useEffect, useMemo, useState } from "react";

import { STORAGE_KEYS } from "@/lib/storage";
import { applyTheme } from "@/theme";
import type { Backup, Book, Exam, FocusEntry, Item, Link, Session } from "@/types";

import { onOff, text, usePersistedJSON, usePersistedSetting } from "./usePersisted";

export type CheckpointMode = "optional" | "required";

const DEFAULT_ASSISTANT_NAME = "Echo";
const TIME_RE = /^\d{1,2}:\d{2}$/;

const clockTime = (fallback: string) => ({
  parse: (raw: string) => (TIME_RE.test(raw) ? raw : fallback),
  serialize: (v: string) => (TIME_RE.test(v) ? v : fallback),
});

const isArrayOf = <T>(v: unknown, guard: (x: unknown) => boolean): v is T[] =>
  Array.isArray(v) && v.every(guard);
const hasId = (x: unknown): boolean =>
  typeof x === "object" && x !== null && typeof (x as { id?: unknown }).id === "number";
const isFocusEntry = (x: unknown): boolean =>
  typeof x === "object" && x !== null && typeof (x as { ts?: unknown }).ts === "string";
const isLink = (x: unknown): boolean =>
  typeof x === "object" && x !== null && typeof (x as { a?: unknown }).a === "string";

export type DebriefStore = ReturnType<typeof useDebriefStore>;

/**
 * All persisted state: the user's data plus their settings.
 * Every setter writes through to storage; the data is available synchronously on first render.
 */
export function useDebriefStore() {
  // --- data -----------------------------------------------------------------
  const [items, setItems, itemsPersisted] = usePersistedJSON<Item[]>(STORAGE_KEYS.items, []);
  const [books, setBooks, booksPersisted] = usePersistedJSON<Book[]>(STORAGE_KEYS.books, []);
  const [sessions, setSessions] = usePersistedJSON<Session[]>(STORAGE_KEYS.sessions, []);
  const [links, setLinks] = usePersistedJSON<Link[]>(STORAGE_KEYS.links, []);
  const [focusLog, setFocusLog] = usePersistedJSON<FocusEntry[]>(STORAGE_KEYS.focus, []);
  const [exams, setExams] = usePersistedJSON<Exam[]>(STORAGE_KEYS.exams, []);

  // --- settings -------------------------------------------------------------
  const [userName, setUserNameRaw] = usePersistedSetting(STORAGE_KEYS.name, "", text);
  const [themeName, setThemeName] = usePersistedSetting(STORAGE_KEYS.theme, "light", text);
  const [checkpointMode, setCheckpointModeRaw] = usePersistedSetting(
    STORAGE_KEYS.checkpoints,
    "optional",
    text,
  );
  const [orbClean, setOrbClean] = usePersistedSetting(STORAGE_KEYS.orbClean, true, onOff);
  const [wakeWord, setWakeWord] = usePersistedSetting(STORAGE_KEYS.wakeWord, false, onOff);
  const [assistantName, setAssistantNameRaw] = usePersistedSetting(
    STORAGE_KEYS.assistantName,
    DEFAULT_ASSISTANT_NAME,
    text,
  );
  const [notifOn, setNotifOn] = usePersistedSetting(STORAGE_KEYS.notifications, false, onOff);
  const morningCodec = useMemo(() => clockTime("08:30"), []);
  const eveningCodec = useMemo(() => clockTime("20:00"), []);
  const [notifMorningTime, setNotifMorningTime] = usePersistedSetting(
    STORAGE_KEYS.notifMorning,
    "08:30",
    morningCodec,
  );
  const [notifEveningTime, setNotifEveningTime] = usePersistedSetting(
    STORAGE_KEYS.notifEvening,
    "20:00",
    eveningCodec,
  );
  const [notifStreakRescue, setNotifStreakRescue] = usePersistedSetting(
    STORAGE_KEYS.notifRescue,
    true,
    onOff,
  );
  const [voiceCardDismissedRaw, setVoiceCardDismissedRaw] = usePersistedSetting(
    STORAGE_KEYS.voiceCard,
    "",
    text,
  );
  const [voiceURI, setVoiceURI] = usePersistedSetting(STORAGE_KEYS.voice, "", text);
  const [bargeInOn, setBargeInOn] = usePersistedSetting(STORAGE_KEYS.bargeIn, false, onOff);

  const themeDark = themeName === "dark";
  useEffect(() => {
    applyTheme(themeDark);
  }, [themeDark]);
  const toggleTheme = useCallback(
    () => setThemeName(themeDark ? "light" : "dark"),
    [themeDark, setThemeName],
  );

  const saveName = useCallback(
    (v: string) => {
      const n = (v || "").trim().slice(0, 30);
      if (n) setUserNameRaw(n);
    },
    [setUserNameRaw],
  );
  const setAssistantName = useCallback(
    (v: string) => setAssistantNameRaw((v || "").trim().slice(0, 24) || DEFAULT_ASSISTANT_NAME),
    [setAssistantNameRaw],
  );
  const setCheckpointMode = useCallback(
    (v: CheckpointMode) => setCheckpointModeRaw(v),
    [setCheckpointModeRaw],
  );
  const voiceCardDismissed = voiceCardDismissedRaw === "dismissed";
  const setVoiceCardDismissed = useCallback(
    () => setVoiceCardDismissedRaw("dismissed"),
    [setVoiceCardDismissedRaw],
  );

  // --- status line ----------------------------------------------------------
  const [note, setSaveNote] = useState("");
  const saveNote =
    note ||
    (!itemsPersisted || !booksPersisted
      ? "Saved locally for this session only — storage unavailable."
      : "");

  // --- backup ---------------------------------------------------------------
  const exportData = useCallback(() => {
    try {
      const payload: Backup = {
        exported: new Date().toISOString(),
        items,
        books,
        sessions,
        links,
        focusLog,
        exams,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "debrief-backup-" + new Date().toISOString().slice(0, 10) + ".json";
      a.click();
      URL.revokeObjectURL(a.href);
    } catch {
      setSaveNote("Couldn't create the backup file.");
    }
  }, [items, books, sessions, links, focusLog, exams]);

  const restoreData = useCallback(
    (file: File | null | undefined) => {
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const d = JSON.parse(String(reader.result || "")) as Partial<Backup>;
          let restored = false;
          if (isArrayOf<Item>(d.items, hasId)) {
            setItems(d.items);
            restored = true;
          }
          if (isArrayOf<Book>(d.books, hasId)) {
            setBooks(d.books);
            restored = true;
          }
          if (isArrayOf<Session>(d.sessions, hasId)) setSessions(d.sessions);
          if (isArrayOf<Link>(d.links, isLink)) setLinks(d.links);
          if (isArrayOf<FocusEntry>(d.focusLog, isFocusEntry)) setFocusLog(d.focusLog);
          if (isArrayOf<Exam>(d.exams, hasId)) setExams(d.exams);
          setSaveNote(restored ? "Backup restored." : "That file isn't a valid Debrief backup.");
        } catch {
          setSaveNote("That file isn't a valid Debrief backup.");
        }
      };
      reader.readAsText(file);
    },
    [setItems, setBooks, setSessions, setLinks, setFocusLog, setExams],
  );

  return {
    // data
    items,
    books,
    sessions,
    links,
    focusLog,
    exams,
    persist: setItems,
    persistBooks: setBooks,
    persistSessions: setSessions,
    persistLinks: setLinks,
    persistFocus: setFocusLog,
    persistExams: setExams,
    saveNote,
    setSaveNote,
    exportData,
    restoreData,
    // settings
    userName,
    saveName,
    themeDark,
    toggleTheme,
    checkpointMode: checkpointMode as CheckpointMode,
    setCheckpointMode,
    orbClean,
    setOrbClean,
    wakeWord,
    setWakeWord,
    assistantName,
    setAssistantName,
    notifOn,
    setNotifOn,
    notifMorningTime,
    setNotifMorningTime,
    notifEveningTime,
    setNotifEveningTime,
    notifStreakRescue,
    setNotifStreakRescue,
    voiceCardDismissed,
    setVoiceCardDismissed,
    voiceURI,
    setVoiceURI,
    bargeInOn,
    setBargeInOn,
  };
}
