// -----------------------------------------------------------------------------
// Calendar-date helpers.
//
// Leave days are CALENDAR dates ('2026-12-24'), not instants: a day off is the
// same day whatever the timezone of the container (UTC in Docker). Every date
// here is an ISO 'YYYY-MM-DD' string, and the arithmetic runs on UTC midnights
// so a daylight saving change never shifts a day.
// -----------------------------------------------------------------------------

import { dateFormatter } from './dateFormatter.js';

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 24 * 60 * 60 * 1000;

// Weekday keys, indexed like Date#getUTCDay (0 = Sunday). They are the values
// of the `work_days` config field: stored by users, never renamed.
export const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

/** True on a real 'YYYY-MM-DD' date ('2026-02-30' is not). */
export function isIsoDate(value) {
  if (typeof value !== 'string') {
    return false;
  }
  const match = value.match(ISO_DATE);
  if (!match) {
    return false;
  }
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return date.toISOString().slice(0, 10) === value;
}

/**
 * Calendar date part of a provider value: '2026-12-24',
 * '2026-12-24T00:00:00' or '2026-12-24T00:00:00+01:00' all read as the date
 * the provider wrote, whatever the offset. Undefined when unreadable.
 */
export function toIsoDate(value) {
  if (typeof value !== 'string') {
    return undefined;
  }
  const candidate = value.trim().slice(0, 10);
  return isIsoDate(candidate) ? candidate : undefined;
}

function toUtc(iso) {
  return Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
}

/** `iso` shifted by `days` (negative goes back). */
export function addDays(iso, days) {
  return new Date(toUtc(iso) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from, to) {
  return Math.round((toUtc(to) - toUtc(from)) / DAY_MS);
}

/** Weekday key of a date ('mon'...'sun'). */
export function weekdayOf(iso) {
  return WEEKDAYS[new Date(toUtc(iso)).getUTCDay()];
}

/** True when `timeZone` is an IANA zone this Node.js knows. */
export function isValidTimeZone(timeZone) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

/**
 * The calendar date and hour of an instant in a timezone: what the user sees
 * on their clock, not the container's UTC.
 * @returns {{ date: string, hour: number }}
 */
export function localClock(instant, timeZone) {
  const parts = Object.fromEntries(
    dateFormatter('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(instant)
      .map(({ type, value }) => [type, value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
}

/** A date written for a reader of `language` ('24 déc. 2026', 'Dec 24, 2026'...). */
export function formatDate(iso, language = 'en') {
  try {
    return dateFormatter(language, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(toUtc(iso)));
  } catch {
    return iso;
  }
}
