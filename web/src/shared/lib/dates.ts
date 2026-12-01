import type { ISODate } from '../types/models';

export interface DateParts {
  year: number;
  month: number; // 1..12
  day: number;   // 1..31
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidISODate(value: string): value is ISODate {
  const m = ISO_DATE_RE.exec(value);
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1) return false;
  return day <= daysInMonth(year, month);
}

export function parseISODate(value: ISODate): DateParts {
  const m = ISO_DATE_RE.exec(value);
  if (!m) {
    throw new Error(`Invalid ISO date: ${value}`);
  }
  return {
    year: Number(m[1]),
    month: Number(m[2]),
    day: Number(m[3]),
  };
}

export function formatDateParts(parts: DateParts): ISODate {
  const y = String(parts.year).padStart(4, '0');
  const m = String(parts.month).padStart(2, '0');
  const d = String(parts.day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  switch (month) {
    case 2:
      return isLeapYear(year) ? 29 : 28;
    case 4:
    case 6:
    case 9:
    case 11:
      return 30;
    default:
      return 31;
  }
}

export function todayLocalISO(now: Date = new Date()): ISODate {
  return formatDateParts({
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
  });
}

/** Add calendar days to a timezone-naive ISO date using UTC-noon arithmetic to avoid DST shifts. */
export function addDaysISO(date: ISODate, days: number): ISODate {
  const { year, month, day } = parseISODate(date);
  const utcNoon = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  utcNoon.setUTCDate(utcNoon.getUTCDate() + days);
  return formatDateParts({
    year: utcNoon.getUTCFullYear(),
    month: utcNoon.getUTCMonth() + 1,
    day: utcNoon.getUTCDate(),
  });
}

/**
 * Add calendar months relative to an anchor day-of-month (clamping month-end
 * dates like Jan 31 -> Feb 28/29 without losing the 31st anchor on later cycles).
 */
export function addMonthsAnchoredISO(
  anchorDate: ISODate,
  monthsToAdd: number,
  anchorDayOverride?: number,
): ISODate {
  const { year, month, day } = parseISODate(anchorDate);
  const anchorDay = anchorDayOverride ?? day;
  const totalMonths = year * 12 + (month - 1) + monthsToAdd;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (totalMonths % 12) + 1;
  const clampedDay = Math.min(anchorDay, daysInMonth(targetYear, targetMonth));
  return formatDateParts({
    year: targetYear,
    month: targetMonth,
    day: clampedDay,
  });
}

/** Add calendar years relative to an anchor day (handles Feb 29 -> Feb 28 -> Feb 29). */
export function addYearsAnchoredISO(
  anchorDate: ISODate,
  yearsToAdd: number,
  anchorDayOverride?: number,
): ISODate {
  return addMonthsAnchoredISO(anchorDate, yearsToAdd * 12, anchorDayOverride);
}

/** Difference in whole calendar days: (to - from). Positive when `to` is in the future. */
export function diffDaysISO(from: ISODate, to: ISODate): number {
  const a = parseISODate(from);
  const b = parseISODate(to);
  const msA = Date.UTC(a.year, a.month - 1, a.day);
  const msB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((msB - msA) / 86_400_000);
}

export function compareISODate(a: ISODate, b: ISODate): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

export function formatFriendlyDate(date: ISODate): string {
  const { year, month, day } = parseISODate(date);
  const d = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  return new Intl.DateTimeFormat('en-AU', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(d);
}
