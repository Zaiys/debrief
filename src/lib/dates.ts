export const DAY = 86_400_000;

/** Local calendar-day key, e.g. "2026-9-10". Used for streaks and once-per-day gates. */
export const dayKey = (d: number | string | Date): string => {
  const x = new Date(d);
  return `${x.getFullYear()}-${x.getMonth() + 1}-${x.getDate()}`;
};

const keyToTime = (k: string): number => {
  const [y, m, d] = String(k).split("-").map(Number);
  return new Date(y, m - 1, d).getTime();
};

export const daysBetweenKeys = (a: string, b: string): number =>
  Math.round((keyToTime(b) - keyToTime(a)) / DAY);

export const daysUntil = (isoDate: string, now = Date.now()): number =>
  Math.ceil((new Date(isoDate).getTime() - now) / DAY);

export const isSameDay = (a: string | number, b: string | number): boolean =>
  new Date(a).toDateString() === new Date(b).toDateString();

export const formatClock = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
