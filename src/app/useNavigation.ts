import { useCallback, useState } from "react";

export type Tab = "today" | "coach" | "library" | "stats" | "settings";
export type LibrarySub = "notes" | "books" | "map";

export const TABS: ReadonlyArray<{ id: Tab; label: string }> = [
  { id: "today", label: "01 Today" },
  { id: "coach", label: "02 Debrief" },
  { id: "library", label: "03 Library" },
  { id: "stats", label: "04 Progress" },
];

/** Scroll anchors. Sections carry these as element ids so any part of the app can jump to them. */
export const SECTION_IDS = {
  review: "section-review",
  focus: "section-focus",
  capture: "section-capture",
  retro: "section-retro",
  settings: "section-settings",
  access: "section-access",
  accessInput: "access-input",
  captureBox: "capture-box",
} as const;

export type Section = "review" | "focus" | "capture" | "retro" | "settings" | "access";

export type Navigation = ReturnType<typeof useNavigation>;

/** Which tab and sub-view is showing, plus the ways other features move the user around. */
export function useNavigation() {
  const [tab, setTab] = useState<Tab>("today");
  const [librarySub, setLibrarySub] = useState<LibrarySub>("notes");
  /** Entry key expanded in the Library archive. */
  const [openEntry, setOpenEntry] = useState<string | null>(null);

  const scrollTo = useCallback((section: Section, delay = 120) => {
    setTimeout(() => {
      document
        .getElementById(SECTION_IDS[section])
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, delay);
  }, []);

  /** Desktop only: auto-focusing on touch devices pops the keyboard open. */
  const focusCaptureBox = useCallback((delay = 500) => {
    if (!window.matchMedia?.("(hover: hover) and (pointer: fine)").matches) return;
    setTimeout(() => document.getElementById(SECTION_IDS.captureBox)?.focus(), delay);
  }, []);

  const goToLibrary = useCallback((sub: LibrarySub = "notes") => {
    setTab("library");
    setLibrarySub(sub);
  }, []);

  /** Settings → the AI access controls, with the first field focused on desktop. */
  const goToAccess = useCallback(() => {
    setTab("settings");
    scrollTo("access", 200);
    if (!window.matchMedia?.("(hover: hover) and (pointer: fine)").matches) return;
    setTimeout(() => document.getElementById(SECTION_IDS.accessInput)?.focus(), 700);
  }, [scrollTo]);

  const openInLibrary = useCallback((key: string) => {
    setTab("library");
    setLibrarySub("notes");
    setOpenEntry(key);
  }, []);

  return {
    tab,
    setTab,
    librarySub,
    setLibrarySub,
    openEntry,
    setOpenEntry,
    scrollTo,
    focusCaptureBox,
    goToLibrary,
    goToAccess,
    openInLibrary,
  };
}
