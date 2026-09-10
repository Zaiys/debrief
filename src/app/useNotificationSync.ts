import { useCallback, useEffect } from "react";

import { topicOf } from "@/lib/keys";
import {
  onNotificationTap,
  requestNotifPermission,
  rescheduleNotifications,
} from "@/notifications";
import type { DebriefStore } from "@/store/useDebriefStore";
import type { Reviewable } from "@/types";

import type { WeeklySummary } from "@/engine/weekly";
import type { Navigation } from "./useNavigation";

interface Args {
  store: DebriefStore;
  nav: Navigation;
  reviewables: Reviewable[];
  streak: number;
  loggedToday: boolean;
  weekly: WeeklySummary;
  /** Close the orb before deep-linking. */
  closeOrb: () => void;
}

/** Keeps pending iOS notifications in step with settings and data, and handles taps. */
export function useNotificationSync({
  store,
  nav,
  reviewables,
  streak,
  loggedToday,
  weekly,
  closeOrb,
}: Args) {
  const {
    items,
    books,
    sessions,
    focusLog,
    notifOn,
    setNotifOn,
    notifMorningTime,
    notifEveningTime,
    notifStreakRescue,
    setSaveNote,
  } = store;

  const enable = useCallback(
    async (v: boolean) => {
      if (!v) {
        setNotifOn(false);
        return;
      }
      const ok = await requestNotifPermission();
      if (!ok) {
        setSaveNote(
          "notifications blocked — allow them for Debrief in iOS Settings, then try again",
        );
        return;
      }
      setNotifOn(true);
    },
    [setNotifOn, setSaveNote],
  );

  // Reschedule (debounced) whenever settings or the underlying data change.
  useEffect(() => {
    const decisions = items
      .filter((i) => i.status === "decision" && i.decision && !i.decision.outcome)
      .map((i) => ({ resolveAt: i.decision!.resolveAt, title: i.text.slice(0, 60) }));
    const nudges = items
      .filter((i) => i.nudgeAt && i.nudgeAt > Date.now() && i.status !== "rebuilt")
      .map((i) => ({ at: i.nudgeAt!, title: topicOf(i.text).slice(0, 60) }));
    const t = setTimeout(() => {
      void rescheduleNotifications({
        enabled: notifOn,
        morningTime: notifMorningTime,
        eveningTime: notifEveningTime,
        streakRescue: notifStreakRescue,
        reviewables,
        decisions,
        nudges,
        streak,
        loggedToday,
        weekly: {
          reviewsDone: weekly.reviewsDone,
          recall: weekly.recall,
          decisions: weekly.decisions.length,
        },
      });
    }, 1200);
    return () => clearTimeout(t);
    // Derived inputs (reviewables, streak, weekly) change only when the data below does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    notifOn,
    notifMorningTime,
    notifEveningTime,
    notifStreakRescue,
    items,
    books,
    sessions,
    focusLog,
  ]);

  // The Sunday retrospective deep-links to Progress → This week.
  useEffect(
    () =>
      onNotificationTap((extra) => {
        if (extra.route === "retro") {
          closeOrb();
          nav.setTab("stats");
          nav.scrollTo("retro", 400);
        }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  return { enable };
}
