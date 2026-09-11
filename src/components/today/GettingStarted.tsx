import type { Navigation } from "@/app/useNavigation";

import { EmptyState } from "../ui/EmptyState";

interface Props {
  nav: Navigation;
  /** Opens the assistant landing. */
  onTalk: () => void;
}

const STEPS = [
  {
    title: "Dump it.",
    detail:
      "Anything you just learned — a lecture point, an idea, a thing you looked up. No tidying.",
  },
  {
    title: "Rebuild it from memory.",
    detail: "A day later, explain it in your own words without looking. That is where it sticks.",
  },
  {
    title: "Get debriefed.",
    detail:
      "The officer only asks questions. Where your answers wobble becomes a gap to close, and the review ladder takes it from there.",
  },
] as const;

/** Shown on Today until the first note exists: the loop the whole app is built around. */
export function GettingStarted({ nav, onTalk }: Props) {
  return (
    <section style={{ order: 0, marginBottom: 20 }}>
      <EmptyState
        eyebrow="How Debrief works"
        title="Explain it or you don't know it."
        steps={STEPS}
        actions={[
          {
            label: "Dump your first thought",
            primary: true,
            onClick: () => {
              nav.scrollTo("capture");
              nav.focusCaptureBox(300);
            },
          },
          { label: "Add a book instead", onClick: () => nav.goToLibrary("books") },
          { label: "Or just talk to her", onClick: onTalk },
        ]}
      >
        Three steps, repeated. Everything else — streaks, recall rate, calibration, the idea map —
        grows out of them.
      </EmptyState>
    </section>
  );
}
