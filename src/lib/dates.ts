/**
 * Calendar dates are 'YYYY-MM-DD' strings with no time zone. All arithmetic and formatting
 * happens in UTC, so a date can never shift by a day. Only `todayLocal` looks at the clock.
 */
const DAY_MS = 86_400_000;
const pad = (value: number, length = 2) => String(value).padStart(length, '0');

const toUtc = (date: string): Date => new Date(`${date}T00:00:00Z`);

export function isCalendarDate(value: string | null | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = toUtc(value);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/** Today in the user's own time zone. */
export function todayLocal(now: Date = new Date()): string {
  return `${pad(now.getFullYear(), 4)}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export const addDays = (date: string, days: number): string =>
  new Date(toUtc(date).getTime() + days * DAY_MS).toISOString().slice(0, 10);

export const mondayOf = (date: string): string =>
  addDays(date, -((toUtc(date).getUTCDay() + 6) % 7));

/** The Monday of the week named by a URL parameter, or of the current week. */
export const weekFromParam = (param: string | null): string =>
  mondayOf(isCalendarDate(param) ? param : todayLocal());

const format = (date: string, options: Intl.DateTimeFormatOptions): string =>
  new Intl.DateTimeFormat(undefined, { ...options, timeZone: 'UTC' }).format(toUtc(date));

export const formatWeekday = (date: string) => format(date, { weekday: 'long' });
export const formatWeekdayShort = (date: string) => format(date, { weekday: 'short' });
export const formatDayMonth = (date: string) => format(date, { day: 'numeric', month: 'short' });
export const formatDayNumber = (date: string) => format(date, { day: 'numeric' });
export const formatLongDate = (date: string) =>
  format(date, { weekday: 'long', day: 'numeric', month: 'long' });
export const formatWeek = (monday: string) =>
  `${formatDayMonth(monday)} – ${formatDayMonth(addDays(monday, 6))}`;

export function describeWeek(monday: string, today: string = todayLocal()): string {
  const current = mondayOf(today);
  if (monday === current) return 'This week';
  if (monday === addDays(current, 7)) return 'Next week';
  if (monday === addDays(current, -7)) return 'Last week';
  return 'Week';
}

/** For real timestamps, such as an invite's expiry, which do belong in local time. */
export const formatInstant = (iso: string): string =>
  new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
export const formatInstantDate = (iso: string): string =>
  new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(iso));
