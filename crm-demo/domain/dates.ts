import type { Millis } from "./types";

export const MIN = 60_000;
export const HOUR = 60 * MIN;
export const DAY = 24 * HOUR;

export const startOfDay = (t: Millis) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
export const endOfDay = (t: Millis) => startOfDay(t) + DAY - 1;
export const startOfMonth = (t: Millis) => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
};
export const addMonths = (t: Millis, n: number) => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth() + n, 1).getTime();
};
/** Whole calendar days from a to b (b later = positive). */
export const daysBetween = (a: Millis, b: Millis) => Math.round((startOfDay(b) - startOfDay(a)) / DAY);
export const at = (day: Millis, hours: number, minutes = 0) => startOfDay(day) + hours * HOUR + minutes * MIN;

const dShort = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" });
const dLong = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" });
const dWeek = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long" });
const tShort = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });
const mShort = new Intl.DateTimeFormat("en-IN", { month: "short" });

export const fmtDate = (t: Millis) => dShort.format(t);
export const fmtDateLong = (t: Millis) => dLong.format(t);
export const fmtWeekday = (t: Millis) => dWeek.format(t);
export const fmtTime = (t: Millis) => tShort.format(t).replace(" ", "\u202f").toLowerCase();
export const fmtMonth = (t: Millis) => mShort.format(t);

/** "Today", "Tomorrow", "Yesterday", "in 3 days", "4 days ago", or a date beyond two weeks. */
export function relDay(t: Millis, now: Millis): string {
  const d = daysBetween(now, t);
  if (d === 0) return "Today";
  if (d === 1) return "Tomorrow";
  if (d === -1) return "Yesterday";
  if (d > 1 && d <= 14) return `in ${d} days`;
  if (d < -1 && d >= -14) return `${-d} days ago`;
  return fmtDate(t);
}

/** Short age: "just now", "25m", "3h", "4d", "6w". */
export function age(t: Millis, now: Millis): string {
  const ms = Math.max(0, now - t);
  if (ms < MIN) return "just now";
  if (ms < HOUR) return `${Math.floor(ms / MIN)}m`;
  if (ms < DAY) return `${Math.floor(ms / HOUR)}h`;
  if (ms < 21 * DAY) return `${Math.floor(ms / DAY)}d`;
  return `${Math.floor(ms / (7 * DAY))}w`;
}

/** "5 min ago", "3 hours ago", "2 days ago" */
export function ago(t: Millis, now: Millis): string {
  const ms = Math.max(0, now - t);
  if (ms < MIN) return "just now";
  if (ms < HOUR) return `${Math.floor(ms / MIN)} min ago`;
  if (ms < DAY) {
    const h = Math.floor(ms / HOUR);
    return `${h} hour${h > 1 ? "s" : ""} ago`;
  }
  const d = Math.floor(ms / DAY);
  if (d < 30) return `${d} day${d > 1 ? "s" : ""} ago`;
  return fmtDate(t);
}

/** Indian financial year label for a date: Dec 2026 → "26-27", Feb 2027 → "26-27". */
export function fyLabel(t: Millis): string {
  const d = new Date(t);
  const start = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
  const yy = (n: number) => String(n % 100).padStart(2, "0");
  return `${yy(start)}-${yy(start + 1)}`;
}

/** Start of the current Indian FY quarter (Apr, Jul, Oct, Jan). */
export function startOfQuarter(t: Millis): Millis {
  const d = new Date(t);
  const m = d.getMonth();
  const qStart = m - (((m - 3) % 3) + 3) % 3;
  return new Date(d.getFullYear(), qStart, 1).getTime();
}

/** Part of day greeting for the dashboard header */
export function greeting(t: Millis) {
  const h = new Date(t).getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}
