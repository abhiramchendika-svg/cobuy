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
