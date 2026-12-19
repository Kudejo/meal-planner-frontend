import { afterEach, describe, expect, it } from 'vitest';
import { addDays, formatDayNumber, formatWeekday, isCalendarDate, mondayOf, todayLocal, weekFromParam } from './dates';

const original = process.env.TZ;
afterEach(() => {
  process.env.TZ = original;
});

describe.each(['Pacific/Honolulu', 'America/New_York', 'UTC', 'Africa/Lagos', 'Pacific/Kiritimati'])('in %s', (zone) => {
  it('keeps calendar dates on their own day', () => {
    process.env.TZ = zone;
    expect(formatWeekday('2026-03-02')).toBe('Monday');
    expect(formatDayNumber('2026-03-02')).toBe('2');
    expect(mondayOf('2026-03-08')).toBe('2026-03-02');
    expect(mondayOf('2026-03-02')).toBe('2026-03-02');
    // Across the US clock change, a leap day and a year end.
    expect(addDays('2026-03-07', 2)).toBe('2026-03-09');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
});

it('takes today from the local clock, on either side of UTC', () => {
  // A Sunday evening in UTC.
  const now = new Date('2026-03-01T23:30:00Z');
  process.env.TZ = 'Pacific/Kiritimati';
  expect(now.getHours()).toBe(13); // Proves that changing TZ takes effect.
  expect(todayLocal(now)).toBe('2026-03-02');
  expect(mondayOf(todayLocal(now))).toBe('2026-03-02');
  process.env.TZ = 'Pacific/Honolulu';
  expect(todayLocal(now)).toBe('2026-03-01');
  expect(mondayOf(todayLocal(now))).toBe('2026-02-23');
});

it('reads the week parameter, ignoring impossible dates', () => {
  expect(weekFromParam('2026-03-04')).toBe('2026-03-02');
  expect(isCalendarDate('2026-02-30')).toBe(false);
  expect(weekFromParam('2026-02-30')).toBe(mondayOf(todayLocal()));
  expect(weekFromParam('nonsense')).toBe(mondayOf(todayLocal()));
});
