/** Display helpers. Times are stored in UTC and shown in India Standard Time. */

const IST = "Asia/Kolkata";

const dateFmt = new Intl.DateTimeFormat("en-IN", {
  timeZone: IST,
  day: "numeric",
  month: "short",
  year: "numeric",
});

const dateTimeFmt = new Intl.DateTimeFormat("en-IN", {
  timeZone: IST,
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

/** "9 Dec 2026" */
export function formatDateIST(d: Date): string {
  return dateFmt.format(d);
}

/** "9 Dec 2026, 4:40 pm IST" */
export function formatDateTimeIST(d: Date): string {
  return `${dateTimeFmt.format(d)} IST`;
}

const isoDateFmt = new Intl.DateTimeFormat("en-CA", { timeZone: IST, year: "numeric", month: "2-digit", day: "2-digit" });

/** Today's date in India as YYYY-MM-DD. */
export function todayIST(now: Date = new Date()): string {
  return isoDateFmt.format(now);
}

/** "2026-12-08" (a calendar date with no time) → "8 Dec 2026". */
export function formatCalendarDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return dateFmt.format(new Date(Date.UTC(y, m - 1, d, 6, 30))); // 12:00 IST, so the day never shifts
}
