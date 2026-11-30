// -----------------------------------------------------------------------------
// The leave calendar: pure functions, no network, no Gladys.
//
// Every provider (Lucca, PayFit, Factorial, the manual list) is turned into the
// same normalized shape, then this module answers the questions the house
// asks: is today a working day? Am I on leave tomorrow? When is my next leave,
// and when do I go back to work?
//
// Normalized leave:
//   { id, type, status: 'approved' | 'pending', days: [{ date, part }] }
// with `part` one of PARTS: a whole day, or its morning or afternoon half.
// -----------------------------------------------------------------------------

import { addDays, daysBetween, isIsoDate, weekdayOf } from './dates.js';
import { publicHoliday } from './holidays.js';

export const PARTS = { FULL: 'full', MORNING: 'morning', AFTERNOON: 'afternoon' };
export const STATUSES = { APPROVED: 'approved', PENDING: 'pending' };

// A leave longer than this is a data error (or a sabbatical: no alarm to adapt).
const MAX_LEAVE_DAYS = 400;
// How far a "back to work" date is searched after the end of a leave.
const MAX_RETURN_SEARCH_DAYS = 31;

/**
 * Build a normalized leave from a date range.
 * @param {object} leave
 * @param {string} leave.id stable id given by the provider
 * @param {string} leave.start first day, 'YYYY-MM-DD'
 * @param {string} [leave.end] last day (inclusive), defaults to `start`
 * @param {boolean} [leave.startsAfternoon] the first day is off from noon only
 * @param {boolean} [leave.endsMorning] the last day is off until noon only
 */
export function leaveFromRange({
  id,
  type = null,
  status = STATUSES.APPROVED,
  start,
  end = start,
  startsAfternoon = false,
  endsMorning = false,
}) {
  if (!isIsoDate(start) || !isIsoDate(end) || end < start) {
    return null;
  }
  const length = daysBetween(start, end);
  if (length > MAX_LEAVE_DAYS) {
    return null;
  }
  const days = [];
  for (let offset = 0; offset <= length; offset += 1) {
    const date = addDays(start, offset);
    let part = PARTS.FULL;
    if (start === end && startsAfternoon && !endsMorning) {
      part = PARTS.AFTERNOON;
    } else if (start === end && endsMorning && !startsAfternoon) {
      part = PARTS.MORNING;
    } else if (date === start && startsAfternoon && start !== end) {
      part = PARTS.AFTERNOON;
    } else if (date === end && endsMorning && start !== end) {
      part = PARTS.MORNING;
    }
    days.push({ date, part });
  }
  return { id: String(id), type: type || null, status, days };
}

function mergeParts(a, b) {
  if (!a) {
    return b;
  }
  if (a === b) {
    return a;
  }
  // Morning + afternoon, or anything + full: the whole day is off.
  return PARTS.FULL;
}

/**
 * The leave calendar of one employee.
 * @param {object[]} leaves normalized leaves
 * @param {{ work_days: string[], public_holidays: string, include_pending: boolean }} config
 */
export function createLeaveCalendar(leaves, config) {
  const byDate = new Map();
  for (const leave of leaves) {
    if (leave.status === STATUSES.PENDING && !config.include_pending) {
      continue;
    }
    for (const { date, part } of leave.days) {
      const current = byDate.get(date);
      byDate.set(date, {
        part: mergeParts(current?.part, part),
        type: current?.type ?? leave.type,
      });
    }
  }

  const isWorkDay = (date) =>
    config.work_days.includes(weekdayOf(date)) && !publicHoliday(date, config.public_holidays);

  /**
   * Everything known about one day.
   * - `onLeave`: a day of leave actually taken (a scheduled work day, not a
   *   public holiday, at least half off);
   * - `workingDay`: the employee works that day, at least half of it.
   */
  function day(date) {
    const holiday = publicHoliday(date, config.public_holidays);
    const scheduled = config.work_days.includes(weekdayOf(date));
    const leave = byDate.get(date);
    const onLeave = Boolean(leave) && scheduled && !holiday;
    return {
      date,
      holiday,
      scheduled,
      onLeave,
      leavePart: onLeave ? leave.part : null,
      leaveType: onLeave ? leave.type : null,
      workingDay: scheduled && !holiday && leave?.part !== PARTS.FULL,
    };
  }

  /**
   * The leave periods ending on or after `from`, oldest first. Days of leave
   * separated only by weekends or public holidays form one period: two weeks
   * off are one holiday, not two.
   */
  function periods(from) {
    const dates = [...byDate.keys()].filter((date) => day(date).onLeave).sort();
    const result = [];
    let current = null;
    for (const date of dates) {
      if (current && bridged(current.end, date)) {
        current.end = date;
        current.dates.push(date);
      } else {
        current = { start: date, end: date, dates: [date] };
        result.push(current);
      }
    }
    return result
      .filter((period) => period.end >= from)
      .map(({ start, end, dates: periodDates }) => {
        const days = periodDates.map(day);
        return {
          start,
          end,
          days: days.reduce((sum, d) => sum + (d.leavePart === PARTS.FULL ? 1 : 0.5), 0),
          firstDayPart: days[0].leavePart,
          type: days.find((d) => d.leaveType)?.leaveType ?? null,
          returnDate: returnDate(end),
        };
      });
  }

  // True when nothing but days off lies strictly between `end` and `next`.
  function bridged(end, next) {
    for (let date = addDays(end, 1); date < next; date = addDays(date, 1)) {
      if (isWorkDay(date)) {
        return false;
      }
    }
    return true;
  }

  // First scheduled working day after a period: when the alarm comes back.
  function returnDate(end) {
    for (let offset = 1; offset <= MAX_RETURN_SEARCH_DAYS; offset += 1) {
      const date = addDays(end, offset);
      if (day(date).workingDay) {
        return date;
      }
    }
    return null;
  }

  return { day, periods };
}

/**
 * Everything the devices, scenes and widget show, for one employee on one day.
 * @param {object[]} leaves normalized leaves
 * @param {object} config normalized config
 * @param {string} today local date 'YYYY-MM-DD'
 */
export function summarize(leaves, config, today) {
  const calendar = createLeaveCalendar(leaves, config);
  const tomorrow = addDays(today, 1);
  // Look back too: a leave that ended on Friday still has its "back to work"
  // on Monday, after a weekend that is no longer part of it.
  const recent = calendar.periods(addDays(today, -MAX_RETURN_SEARCH_DAYS));
  const periods = recent.filter((period) => period.end >= today);
  const next = periods[0] ?? null;
  return {
    today: calendar.day(today),
    tomorrow: calendar.day(tomorrow),
    periods,
    next,
    daysUntilNextLeave: next ? Math.max(0, daysBetween(today, next.start)) : null,
    // The period that starts tomorrow, and the one whose return is tomorrow.
    startingTomorrow: periods.find((period) => period.start === tomorrow) ?? null,
    returningTomorrow: recent.find((period) => period.returnDate === tomorrow) ?? null,
    day: calendar.day,
  };
}

// -----------------------------------------------------------------------------
// Manual list: the leave days typed in the configuration, fully local.
// -----------------------------------------------------------------------------

const MORNING_WORDS = ['am', 'morning', 'matin', 'vormittag', 'manana', 'mañana'];
const AFTERNOON_WORDS = ['pm', 'afternoon', 'apres-midi', 'après-midi', 'nachmittag', 'tarde'];

/**
 * Parse the manual list, one entry per line or separated by `,` or `;`:
 *   2026-12-24            a whole day
 *   2026-12-21..2027-01-02  a range (also written 2026-12-21/2027-01-02)
 *   2027-03-03 am         a half day (am/pm, matin/après-midi...)
 * @returns {{ leaves: object[], errors: string[] }}
 */
export function parseManualLeaves(text) {
  const leaves = [];
  const errors = [];
  for (const raw of String(text ?? '').split(/[\n,;]/)) {
    const entry = raw.trim();
    if (!entry) {
      continue;
    }
    const match = entry.match(
      /^(\d{4}-\d{2}-\d{2})(?:\s*(?:\.\.|\/|→)\s*(\d{4}-\d{2}-\d{2}))?\s*(.*)$/u,
    );
    const suffix = match?.[3]?.trim().toLowerCase() ?? '';
    const isMorning = MORNING_WORDS.includes(suffix);
    const isAfternoon = AFTERNOON_WORDS.includes(suffix);
    const leave =
      match && (suffix === '' || ((isMorning || isAfternoon) && !match[2]))
        ? leaveFromRange({
            id: `manual:${match[1]}:${match[2] ?? match[1]}:${suffix}`,
            type: null,
            start: match[1],
            end: match[2] ?? match[1],
            startsAfternoon: isAfternoon,
            endsMorning: isMorning,
          })
        : null;
    if (leave) {
      leaves.push(leave);
    } else {
      errors.push(entry);
    }
  }
  return { leaves, errors };
}
