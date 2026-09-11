import { useCallback, useEffect, useRef, useState } from "react";

import { DebriefTab } from "@/components/debrief/DebriefTab";
import { Header } from "@/components/layout/Header";
import { LibraryTab } from "@/components/library/LibraryTab";
import { OrbLanding } from "@/components/orb/OrbLanding";
import { ProgressTab } from "@/components/progress/ProgressTab";
import { SettingsView } from "@/components/settings/SettingsView";
import { TodayTab } from "@/components/today/TodayTab";
import { useAccount } from "@/features/account/useAccount";
import { useAssistant } from "@/features/assistant/useAssistant";
import { useBooks } from "@/features/books/useBooks";
import { useCapture } from "@/features/capture/useCapture";
import { useCoach } from "@/features/coach/useCoach";
import { useFocusTimer } from "@/features/focus/useFocusTimer";
import { useMaterialHints } from "@/features/hints/useMaterialHints";
import { useArchive } from "@/features/library/useArchive";
import { useGaps } from "@/features/library/useGaps";
import { useSourcesAndCards } from "@/features/library/useSourcesAndCards";
import { useProgress } from "@/features/progress/useProgress";
import { useRebuild } from "@/features/rebuild/useRebuild";
import { useResearchScout } from "@/features/research/useResearchScout";
import { useReview } from "@/features/review/useReview";
import { useVoices } from "@/features/voice/useVoices";
import { setTtsListener, speak } from "@/speech";
import { useDebriefStore } from "@/store/useDebriefStore";
import { C, mono } from "@/theme";
import type { Item } from "@/types";

import { useNavigation } from "./app/useNavigation";
import { useNow } from "./app/useNow";

/**
 * Composition root. Each feature owns its state in a hook; the tabs receive
 * exactly the slices they render. Nothing here talks to the model directly.
 */
export default function App() {
  const store = useDebriefStore();
  const nav = useNavigation();
  const now = useNow();

  // Global speaking indicator, driven by the speech layer.
  const [speaking, setSpeaking] = useState(false);
  useEffect(() => {
    setTtsListener(setSpeaking);
    return () => setTtsListener(null);
  }, []);

  const account = useAccount();
  const voices = useVoices({ store, account, refreshTrigger: nav.tab === "stats" });
  const announce = useCallback(
    (text: string) => {
      if (voices.voiceOut) speak(text);
    },
    [voices.voiceOut],
  );

  const focus = useFocusTimer({
    focusLog: store.focusLog,
    persistFocus: store.persistFocus,
    announce,
    now,
  });
  const capture = useCapture({ items: store.items, persist: store.persist });
  const showCoach = useCallback(() => nav.setTab("coach"), [nav]);
  const showNotes = useCallback(() => nav.goToLibrary("notes"), [nav]);
  const rebuild = useRebuild({ items: store.items, persist: store.persist, show: showNotes });

  // The coach and the archive reference each other: deleting a chat resets the live
  // session, and hints read the archive. The archive is created first and reaches the
  // coach through a ref that is filled in once the coach exists.
  const sessionDeletedRef = useRef<(id: number) => void>(() => {});
  const onSessionDeleted = useCallback((id: number) => sessionDeletedRef.current(id), []);
  const archive = useArchive({ store, onSessionDeleted });
  const hints = useMaterialHints({
    items: store.items,
    entryByKey: archive.entryByKey,
    linkedKeysOf: archive.linkedKeysOf,
  });
  const coach = useCoach({
    store,
    speakReply: announce,
    show: showCoach,
    fetchHint: hints.fetchHint,
  });
  useEffect(() => {
    sessionDeletedRef.current = coach.onSessionDeleted;
  }, [coach.onSessionDeleted]);

  const review = useReview({ store, coach, fetchHint: hints.fetchHint, now });
  const shelf = useBooks({ store, coach, checkpointMode: store.checkpointMode });
  const gaps = useGaps({ store, gapsOf: archive.gapsOf });
  const cards = useSourcesAndCards({ store });
  const scout = useResearchScout({
    items: store.items,
    persist: store.persist,
    setSaveNote: store.setSaveNote,
  });
  const progress = useProgress({ store, reviewables: review.reviewables, now });

  const assistant = useAssistant({
    store,
    nav,
    clearCapture: capture.clear,
    focus,
    review,
    archive,
    scout,
    hints,
    progress,
    speaking,
  });

  const removeItem = useCallback(
    (item: Item) => store.persist(store.items.filter((x) => x.id !== item.id)),
    [store],
  );
  const recording =
    capture.speech.listening ||
    rebuild.speech.listening ||
    coach.speech.listening ||
    shelf.speech.listening ||
    review.speech.listening;

  return (
    <div
      style={{
        height: "100%",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        background: C.bg,
        color: C.ink,
      }}
    >
      <OrbLanding
        assistant={assistant}
        assistantName={store.assistantName}
        userName={store.userName}
        saveName={store.saveName}
        orbClean={store.orbClean}
        wakeWord={store.wakeWord}
        speaking={speaking}
        themeDark={store.themeDark}
        aiReady={account.ready}
        setupHint={
          account.mode === "hosted"
            ? "sign in once with your email, no key needed"
            : "a free key from Google or Groq, or your own Claude key"
        }
        onSetupAi={() => {
          assistant.diveIn();
          nav.goToAccess();
        }}
      />

      <Header
        tab={nav.tab}
        onTab={nav.setTab}
        recording={recording}
        speaking={speaking}
        timer={focus}
        themeDark={store.themeDark}
        onToggleTheme={store.toggleTheme}
        onOpenAssistant={assistant.reopen}
        onOpenSettings={() => nav.setTab("settings")}
      />

      <main
        className="main-col"
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: "auto",
          overflowX: "hidden",
          WebkitOverflowScrolling: "touch",
          overscrollBehaviorY: "contain",
          padding: "24px 20px 80px",
        }}
      >
        <div style={{ maxWidth: 720, margin: "0 auto", display: "flex", flexDirection: "column" }}>
          {store.saveNote && (
            <div role="status" style={{ ...mono, fontSize: 11, color: C.rec, marginBottom: 12 }}>
              {store.saveNote}
            </div>
          )}

          {nav.tab === "today" && (
            <TodayTab
              nav={nav}
              items={store.items}
              exams={store.exams}
              capture={capture}
              vision={assistant.vision}
              review={review}
              focus={focus}
              streak={progress.streak}
              gapsOpen={progress.allGaps.length - progress.gapsClosed}
              noticedFlag={assistant.flags[0]?.text ?? ""}
              onRebuild={rebuild.open}
              onDebrief={coach.startSession}
              onRemove={removeItem}
              hasAnything={
                store.items.length > 0 || store.books.length > 0 || store.sessions.length > 0
              }
              onTalk={assistant.reopen}
            />
          )}
          {nav.tab === "coach" && <DebriefTab coach={coach} voices={voices} />}
          {nav.tab === "library" && (
            <LibraryTab
              nav={nav}
              items={store.items}
              books={store.books}
              links={store.links}
              exams={store.exams}
              checkpointMode={store.checkpointMode}
              rebuild={rebuild}
              shelf={shelf}
              archive={archive}
              gaps={gaps}
              cards={cards}
              hints={hints}
              coach={coach}
              scout={scout}
              onDebrief={coach.startSession}
            />
          )}
          {nav.tab === "stats" && (
            <ProgressTab
              store={store}
              progress={progress}
              reviewables={review.reviewables}
              booksFinished={shelf.finishedCount}
              pagesRead={shelf.pagesRead}
            />
          )}
          {nav.tab === "settings" && (
            <SettingsView
              store={store}
              voices={voices}
              account={account}
              version={__APP_VERSION__}
            />
          )}
        </div>
      </main>
    </div>
  );
}
