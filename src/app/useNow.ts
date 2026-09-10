import { useEffect, useState } from "react";

/**
 * The current time, refreshed on an interval, so due-ness, streaks and day
 * boundaries are computed from one consistent value per render.
 */
export function useNow(intervalMs = 60_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}
