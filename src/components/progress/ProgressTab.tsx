import type { Progress } from "@/features/progress/useProgress";
import type { DebriefStore } from "@/store/useDebriefStore";
import type { Reviewable } from "@/types";

import { EmptyState } from "../ui/EmptyState";
import { ActivityChart, StrengthLadder, WeeklyRetro } from "./Charts";
import { StatsGrid } from "./StatsGrid";

interface Props {
  store: DebriefStore;
  progress: Progress;
  reviewables: Reviewable[];
  booksFinished: number;
  pagesRead: number;
}

/** Streak, recall, calibration, judgment, the weekly retrospective, and settings. */
export function ProgressTab({ store, progress, reviewables, booksFinished, pagesRead }: Props) {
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
        <EmptyState
          eyebrow="Progress"
          title="Your stats will appear once you've saved and reviewed a few things."
          steps={[
            { title: "Streak", detail: "counts every day you review, rebuild or focus." },
            { title: "Recall rate", detail: "appears after your first reviews." },
            {
              title: "Calibration",
              detail: "shows whether you know what you know — it needs a few confidence ratings.",
            },
            { title: "Judgment", detail: "grows as logged decisions come due and get resolved." },
          ]}
        >
          Everything you do — dumps, blurts, quizzes, chapters — counts.
        </EmptyState>
      )}
    </section>
  );
}
