// -----------------------------------------------------------------------------
// Public holidays, computed locally: no network, no API key.
//
// A public holiday is not a working day: the alarm stays off and the heating
// follows the weekend schedule, exactly like a day of leave. Only the national
// holidays are listed (regional ones vary too much); France also has the
// Alsace-Moselle variant, used by a large share of its workforce.
// -----------------------------------------------------------------------------

import { addDays } from './dates.js';

// Values of the `public_holidays` config field: stored by users, never renamed.
export const HOLIDAY_CALENDARS = ['fr', 'fr_alsace_moselle', 'de', 'es', 'none'];

/** Easter Sunday of a Gregorian year (anonymous Gregorian algorithm). */
export function easterSunday(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function fixed(year, monthDay, name) {
  return [`${year}-${monthDay}`, name];
}

function holidayList(year, calendar) {
  const easter = easterSunday(year);
  const fromEaster = (days, name) => [addDays(easter, days), name];
  switch (calendar) {
    case 'fr':
    case 'fr_alsace_moselle': {
      const list = [
        fixed(year, '01-01', "New Year's Day"),
        fromEaster(1, 'Easter Monday'),
        fixed(year, '05-01', 'Labour Day'),
        fixed(year, '05-08', 'Victory in Europe Day'),
        fromEaster(39, 'Ascension Day'),
        fromEaster(50, 'Whit Monday'),
        fixed(year, '07-14', 'Bastille Day'),
        fixed(year, '08-15', 'Assumption Day'),
        fixed(year, '11-01', "All Saints' Day"),
        fixed(year, '11-11', 'Armistice Day'),
        fixed(year, '12-25', 'Christmas Day'),
      ];
      if (calendar === 'fr_alsace_moselle') {
        list.push(fromEaster(-2, 'Good Friday'), fixed(year, '12-26', "St Stephen's Day"));
      }
      return list;
    }
    case 'de':
      return [
        fixed(year, '01-01', "New Year's Day"),
        fromEaster(-2, 'Good Friday'),
        fromEaster(1, 'Easter Monday'),
        fixed(year, '05-01', 'Labour Day'),
        fromEaster(39, 'Ascension Day'),
        fromEaster(50, 'Whit Monday'),
        fixed(year, '10-03', 'German Unity Day'),
        fixed(year, '12-25', 'Christmas Day'),
        fixed(year, '12-26', "St Stephen's Day"),
      ];
    case 'es':
      return [
        fixed(year, '01-01', "New Year's Day"),
        fixed(year, '01-06', 'Epiphany'),
        fromEaster(-2, 'Good Friday'),
        fixed(year, '05-01', 'Labour Day'),
        fixed(year, '08-15', 'Assumption Day'),
        fixed(year, '10-12', 'National Day of Spain'),
        fixed(year, '11-01', "All Saints' Day"),
        fixed(year, '12-06', 'Constitution Day'),
        fixed(year, '12-08', 'Immaculate Conception'),
        fixed(year, '12-25', 'Christmas Day'),
      ];
    default:
      return [];
  }
}

const cache = new Map();

/**
 * Name of the public holiday falling on `iso` in `calendar`, or null.
 * @param {string} iso 'YYYY-MM-DD'
 * @param {string} calendar one of HOLIDAY_CALENDARS
 */
export function publicHoliday(iso, calendar) {
  const year = Number(iso.slice(0, 4));
  const cacheKey = `${calendar}:${year}`;
  if (!cache.has(cacheKey)) {
    cache.set(cacheKey, new Map(holidayList(year, calendar)));
  }
  return cache.get(cacheKey).get(iso) ?? null;
}
