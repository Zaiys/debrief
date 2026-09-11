import type { Navigation } from "@/app/useNavigation";
import type { Vision } from "@/features/assistant/useVision";
import type { Capture } from "@/features/capture/useCapture";
import type { FocusTimer } from "@/features/focus/useFocusTimer";
import type { Review } from "@/features/review/useReview";
import type { Exam, Item } from "@/types";

import { CapturePanel } from "./CapturePanel";
import { FocusPanel } from "./FocusPanel";
import { GettingStarted } from "./GettingStarted";
import { ReviewPanel } from "./ReviewPanel";
import { StillToDo } from "./StillToDo";

interface Props {
  nav: Navigation;
  items: Item[];
  exams: Exam[];
  capture: Capture;
  vision: Vision;
  review: Review;
  focus: FocusTimer;
  streak: number;
  gapsOpen: number;
  noticedFlag: string;
  onRebuild: (id: number) => void;
  onDebrief: (item: Item) => void;
  onRemove: (item: Item) => void;
  /** Whether anything has been saved yet, in any collection. */
  hasAnything: boolean;
  onTalk: () => void;
}

/** Sections are rendered in DOM order but displayed by `order`: to-do, review, focus, capture. */
export function TodayTab(props: Props) {
  const { nav, items, exams, capture, vision, review, focus, streak, gapsOpen, noticedFlag } =
    props;
  return (
    <>
      {props.hasAnything ? (
        <StillToDo
          items={items}
          dueNow={review.dueNow}
          gapsOpen={gapsOpen}
          streak={streak}
          noticedFlag={noticedFlag}
          nav={nav}
        />
      ) : (
        <GettingStarted nav={nav} onTalk={props.onTalk} />
      )}
      <CapturePanel
        capture={capture}
        vision={vision}
        items={items}
        nav={nav}
        onRebuild={props.onRebuild}
        onDebrief={props.onDebrief}
        onRemove={props.onRemove}
      />
      <ReviewPanel review={review} exams={exams} nav={nav} />
      <FocusPanel focus={focus} nav={nav} />
    </>
  );
}
