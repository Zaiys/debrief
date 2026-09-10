import type { Progress } from "@/features/progress/useProgress";
import type { Voices } from "@/features/voice/useVoices";
import type { DebriefStore } from "@/store/useDebriefStore";
import { C } from "@/theme";
import type { Reviewable } from "@/types";

import { ActivityChart, StrengthLadder, WeeklyRetro } from "./Charts";
import { SettingsPanel } from "./SettingsPanel";
import { StatsGrid } from "./StatsGrid";

interface Props {
  store: DebriefStore;
  progress: Progress;
  reviewables: Reviewable[];
  voices: Voices;
  booksFinished: number;
  pagesRead: number;
  onEnableNotifications: (v: boolean) => void;
}

/** Streak, recall, calibration, judgment, the weekly retrospective, and settings. */
export function ProgressTab({
  store,
  progress,
  reviewables,
  voices,
  booksFinished,
  pagesRead,
  onEnableNotifications,
}: Props) {
  const hasData = reviewables.length > 0 || store.sessions.length > 0;
  return (
    <section>
      {hasData ? (
        <>
          <StatsGrid
            progress={progress}
            sessionCount={store.sessions.length}
            booksFinished={booksFinished}
            pagesRead={pagesRead}
            focusBlocks={store.focusLog.length}
          />
          <ActivityChart days={progress.last14} />
          <WeeklyRetro
            weekly={progress.weekly}
            streak={progress.streak}
            longestStreak={progress.longestStreak}
          />
          <StrengthLadder
            mastery={progress.mastery}
            total={reviewables.length}
            strongest={progress.strongest}
          />
        </>
      ) : (
        <p style={{ color: C.inkSoft, fontSize: 14 }}>
          Your stats will appear once you&apos;ve saved and reviewed a few things. Everything you do
          — dumps, blurts, quizzes, chapters — counts.
        </p>
      )}
      {/* Settings are always reachable, so a new user can enter an API key before saving anything. */}
      <SettingsPanel store={store} voices={voices} onEnableNotifications={onEnableNotifications} />
    </section>
  );
}
