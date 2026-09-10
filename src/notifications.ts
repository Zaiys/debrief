import type { LocalNotificationSchema } from "@capacitor/local-notifications";
import { LocalNotifications } from "@capacitor/local-notifications";

import { isNativePlatform } from "@/speech";
import type { Reviewable } from "@/types";

/**
 * Local notifications (iOS only; no-ops on the web).
 *
 * Every body is counts and the user's own titles — nothing generated.
 * Permission is requested on first enable, never on launch.
 */

export const requestNotifPermission = async (): Promise<boolean> => {
  if (!isNativePlatform()) return true; // web: scheduling is a no-op anyway
  try {
    const res = await LocalNotifications.requestPermissions();
    return res.display === "granted";
  } catch {
    return false;
  }
};

interface ClockTime {
  h: number;
  m: number;
}

const parseTime = (hhmm: string | undefined, fallback: ClockTime): ClockTime => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm || "");
  if (!m) return fallback;
  return { h: Math.min(23, +m[1]), m: Math.min(59, +m[2]) };
};

export interface NotificationConfig {
  enabled: boolean;
  morningTime: string;
  eveningTime: string;
  streakRescue: boolean;
  reviewables: Reviewable[];
  decisions: Array<{ resolveAt: number; title: string }>;
  nudges?: Array<{ at: number; title: string }>;
  streak: number;
  loggedToday: boolean;
  weekly?: { reviewsDone: number; recall: number | null; decisions: number } | null;
}

const IDS = {
  morning: 1,
  streakRescue: 2,
  weekly: 3,
  decisionBase: 1000,
  nudgeBase: 2000,
} as const;

/**
 * Cancel-and-rebuild: called (debounced) whenever settings or the underlying
 * data change, so pending notifications always reflect current state.
 */
export const rescheduleNotifications = async (cfg: NotificationConfig): Promise<void> => {
  if (!isNativePlatform()) return;
  try {
    const pending = await LocalNotifications.getPending();
    if (pending.notifications?.length) {
      await LocalNotifications.cancel({
        notifications: pending.notifications.map((n) => ({ id: n.id })),
      });
    }
  } catch {
    /* nothing pending */
  }
  if (!cfg.enabled) return;
  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== "granted") return;
  } catch {
    return;
  }

  const now = new Date();
  const toSchedule: LocalNotificationSchema[] = [];

  // Morning summary at the next occurrence — only when something is due by the end of that day.
  const mt = parseTime(cfg.morningTime, { h: 8, m: 30 });
  const morning = new Date(now);
  morning.setHours(mt.h, mt.m, 0, 0);
  if (morning <= now) morning.setDate(morning.getDate() + 1);
  const endOfThatDay = new Date(morning);
  endOfThatDay.setHours(23, 59, 59, 999);
  const revDue = cfg.reviewables.filter(
    (r) => r.kind !== "decision" && r.sr.due <= endOfThatDay.getTime(),
  ).length;
  const decDue = cfg.reviewables.filter(
    (r) => r.kind === "decision" && r.sr.due <= endOfThatDay.getTime(),
  ).length;
  if (revDue || decDue) {
    const parts: string[] = [];
    if (revDue) parts.push(`${revDue} review${revDue > 1 ? "s" : ""} due`);
    if (decDue) parts.push(`${decDue} decision${decDue > 1 ? "s" : ""} to face`);
    toSchedule.push({
      id: IDS.morning,
      title: "Debrief",
      body: parts.join(", "),
      schedule: { at: morning },
    });
  }

  // One notification the moment each unresolved decision reaches its resolve date.
  cfg.decisions.slice(0, 40).forEach((d, i) => {
    const at = new Date(d.resolveAt);
    if (at > now) {
      toSchedule.push({
        id: IDS.decisionBase + i,
        title: "Debrief",
        body: `Time to face it: ${d.title}`,
        schedule: { at },
      });
    }
  });

  // Rebuild nudges set from the assistant ("remind me to rebuild it tomorrow"); cleared by rebuilding.
  (cfg.nudges || []).slice(0, 20).forEach((n, i) => {
    const at = new Date(n.at);
    if (at > now) {
      toSchedule.push({
        id: IDS.nudgeBase + i,
        title: "Debrief",
        body: `Time to rebuild: ${n.title}`,
        schedule: { at },
      });
    }
  });

  // Sunday-morning retrospective at the morning-summary time; taps deep-link to Progress → This week.
  if (cfg.weekly) {
    const sunday = new Date(now);
    sunday.setHours(mt.h, mt.m, 0, 0);
    sunday.setDate(sunday.getDate() + ((7 - sunday.getDay()) % 7));
    if (sunday <= now) sunday.setDate(sunday.getDate() + 7);
    const w = cfg.weekly;
    const bits = [`${w.reviewsDone} review${w.reviewsDone === 1 ? "" : "s"}`];
    if (w.recall !== null && w.recall !== undefined) bits.push(`recall ${w.recall}%`);
    if (w.decisions) bits.push(`${w.decisions} decision${w.decisions === 1 ? "" : "s"} faced`);
    toSchedule.push({
      id: IDS.weekly,
      title: "Debrief — this week",
      body: `${bits.join(", ")}. Open your retrospective.`,
      schedule: { at: sunday },
      extra: { route: "retro" },
    });
  }

  // Streak rescue tonight — streak ≥3 and nothing logged yet today.
  if (cfg.streakRescue && cfg.streak >= 3 && !cfg.loggedToday) {
    const et = parseTime(cfg.eveningTime, { h: 20, m: 0 });
    const evening = new Date(now);
    evening.setHours(et.h, et.m, 0, 0);
    if (evening > now) {
      toSchedule.push({
        id: IDS.streakRescue,
        title: "Debrief",
        body: `Your ${cfg.streak}-day streak ends at midnight. One review keeps it.`,
        schedule: { at: evening },
      });
    }
  }

  if (toSchedule.length) {
    try {
      await LocalNotifications.schedule({ notifications: toSchedule });
    } catch {
      /* scheduling unavailable */
    }
  }
};

export interface NotificationRoute {
  route?: string;
}

/** Subscribe to notification taps. Returns an unsubscribe function. */
export const onNotificationTap = (cb: (extra: NotificationRoute) => void): (() => void) => {
  if (!isNativePlatform()) return () => {};
  let remove: (() => void) | null = null;
  LocalNotifications.addListener("localNotificationActionPerformed", (ev) => {
    try {
      cb((ev?.notification?.extra as NotificationRoute) || {});
    } catch {
      /* listener errors must not propagate into the plugin */
    }
  })
    .then((h) => {
      remove = () => h.remove();
    })
    .catch(() => {});
  return () => {
    remove?.();
  };
};
