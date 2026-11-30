// Dates, public holidays, the leave calendar and the configuration: pure
// functions, no network, no Gladys.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, daysBetween, isIsoDate, localClock, toIsoDate, weekdayOf } from '../src/dates.js';
import { easterSunday, publicHoliday } from '../src/holidays.js';
import {
  PARTS,
  STATUSES,
  createLeaveCalendar,
  leaveFromRange,
  parseManualLeaves,
  summarize,
} from '../src/leaves.js';
import { DEFAULT_CONFIG, listEmployees, normalizeConfig } from '../src/config.js';

const config = normalizeConfig();

test('calendar dates survive month ends, leap years and daylight saving', () => {
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(addDays('2026-03-28', 2), '2026-03-30', 'across the spring DST change');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(daysBetween('2026-12-24', '2027-01-02'), 9);
  assert.equal(weekdayOf('2026-12-25'), 'fri');
  assert.ok(isIsoDate('2028-02-29'));
  assert.ok(!isIsoDate('2026-02-30'));
  assert.equal(toIsoDate('2026-12-24T00:00:00+01:00'), '2026-12-24');
  assert.equal(toIsoDate('not a date'), undefined);
});

test('the local clock follows the user timezone, not the container UTC', () => {
  const instant = new Date('2026-12-24T23:30:00Z');
  assert.deepEqual(localClock(instant, 'Europe/Paris'), { date: '2026-12-25', hour: 0 });
  assert.deepEqual(localClock(instant, 'America/New_York'), { date: '2026-12-24', hour: 18 });
});

test('Easter and the public holidays derived from it', () => {
  assert.equal(easterSunday(2026), '2026-04-05');
  assert.equal(easterSunday(2027), '2027-03-28');
  assert.equal(publicHoliday('2026-04-06', 'fr'), 'Easter Monday');
  assert.equal(publicHoliday('2026-05-14', 'fr'), 'Ascension Day');
  assert.equal(publicHoliday('2026-05-25', 'fr'), 'Whit Monday');
  assert.equal(publicHoliday('2026-04-03', 'fr'), null, 'Good Friday is not a French holiday');
  assert.equal(publicHoliday('2026-04-03', 'fr_alsace_moselle'), 'Good Friday');
  assert.equal(publicHoliday('2026-12-26', 'fr_alsace_moselle'), "St Stephen's Day");
  assert.equal(publicHoliday('2026-10-03', 'de'), 'German Unity Day');
  assert.equal(publicHoliday('2026-10-12', 'es'), 'National Day of Spain');
  assert.equal(publicHoliday('2026-12-25', 'none'), null);
});

test('a range becomes days, with half days at its ends', () => {
  const leave = leaveFromRange({
    id: 'x',
    start: '2026-12-23',
    end: '2026-12-25',
    startsAfternoon: true,
    endsMorning: true,
  });
  assert.deepEqual(leave.days, [
    { date: '2026-12-23', part: PARTS.AFTERNOON },
    { date: '2026-12-24', part: PARTS.FULL },
    { date: '2026-12-25', part: PARTS.MORNING },
  ]);
  assert.equal(leaveFromRange({ id: 'y', start: '2026-12-25', end: '2026-12-24' }), null);
  assert.equal(leaveFromRange({ id: 'z', start: 'nope' }), null);
});

test('a day of leave is no working day, a half day still is', () => {
  const calendar = createLeaveCalendar(
    [
      leaveFromRange({ id: 'a', start: '2026-12-21' }),
      leaveFromRange({ id: 'b', start: '2026-12-22', endsMorning: true }),
    ],
    config,
  );
  const monday = calendar.day('2026-12-21');
  assert.equal(monday.onLeave, true);
  assert.equal(monday.workingDay, false);
  const tuesday = calendar.day('2026-12-22');
  assert.equal(tuesday.onLeave, true);
  assert.equal(tuesday.leavePart, PARTS.MORNING);
  assert.equal(tuesday.workingDay, true);
  const wednesday = calendar.day('2026-12-23');
  assert.equal(wednesday.onLeave, false);
  assert.equal(wednesday.workingDay, true);
  assert.equal(calendar.day('2026-12-25').workingDay, false, 'Christmas is a public holiday');
  assert.equal(calendar.day('2026-12-26').workingDay, false, 'Saturday is not scheduled');
});

test('the working days of the config decide what a weekend is', () => {
  const fourDays = normalizeConfig({ work_days: ['mon', 'tue', 'thu', 'fri'] });
  const calendar = createLeaveCalendar([], fourDays);
  assert.equal(calendar.day('2026-12-16').workingDay, false, 'Wednesday off');
  assert.equal(calendar.day('2026-12-17').workingDay, true);
});

test('two weeks of leave around a weekend and Christmas make one period', () => {
  const leaves = [
    leaveFromRange({ id: 'a', start: '2026-12-21', end: '2026-12-24' }),
    leaveFromRange({ id: 'b', start: '2026-12-28', end: '2027-01-01' }),
  ];
  const summary = summarize(leaves, config, '2026-12-10');
  assert.equal(summary.periods.length, 1);
  const [period] = summary.periods;
  assert.equal(period.start, '2026-12-21');
  assert.equal(period.end, '2026-12-31', 'New Year is a holiday, not a day of leave');
  assert.equal(period.days, 8);
  assert.equal(period.returnDate, '2027-01-04', 'back on the Monday after New Year');
  assert.equal(summary.daysUntilNextLeave, 11);
});

test('the summary tells today, tomorrow and the evening reminders', () => {
  const leaves = [leaveFromRange({ id: 'a', start: '2026-12-21', end: '2026-12-24', type: 'CP' })];
  const sunday = summarize(leaves, config, '2026-12-20');
  assert.equal(sunday.today.workingDay, false);
  assert.equal(sunday.tomorrow.onLeave, true);
  assert.equal(sunday.startingTomorrow.start, '2026-12-21');
  assert.equal(sunday.startingTomorrow.type, 'CP');

  const during = summarize(leaves, config, '2026-12-22');
  assert.equal(during.today.onLeave, true);
  assert.equal(during.daysUntilNextLeave, 0);
  assert.equal(during.next.start, '2026-12-21');

  // Thursday 24 is the last day, Friday 25 a holiday: back on Monday 28.
  const saturday = summarize(leaves, config, '2026-12-27');
  assert.equal(saturday.periods.length, 0, 'the period is over');
  assert.equal(saturday.returningTomorrow.returnDate, '2026-12-28');
  assert.equal(saturday.daysUntilNextLeave, null);
});

test('pending leave counts only when the config says so', () => {
  const leaves = [leaveFromRange({ id: 'p', start: '2026-12-21', status: STATUSES.PENDING })];
  assert.equal(summarize(leaves, config, '2026-12-21').today.onLeave, false);
  const withPending = normalizeConfig({ include_pending: true });
  assert.equal(summarize(leaves, withPending, '2026-12-21').today.onLeave, true);
});

test('the manual list reads days, ranges and half days in several languages', () => {
  const { leaves, errors } = parseManualLeaves(
    '2026-12-24, 2026-12-28..2026-12-31; 2027-03-03 matin\n2027-03-04 pm, 2027-03-05/2027-03-06, oops',
  );
  assert.deepEqual(errors, ['oops']);
  assert.equal(leaves.length, 5);
  assert.deepEqual(leaves[2].days, [{ date: '2027-03-03', part: PARTS.MORNING }]);
  assert.deepEqual(leaves[3].days, [{ date: '2027-03-04', part: PARTS.AFTERNOON }]);
  assert.equal(leaves[1].days.length, 4);
  assert.equal(leaves[4].days.length, 2);
  assert.deepEqual(parseManualLeaves(''), { leaves: [], errors: [] });
});

test('normalizeConfig returns the defaults when called with no argument', () => {
  assert.deepEqual(normalizeConfig(), DEFAULT_CONFIG);
});

test('normalizeConfig coerces and bounds the form values', () => {
  const normalized = normalizeConfig({
    provider: 'unknown',
    notify_hour: '25',
    poll_frequency: '60',
    timezone: 'Mars/Olympus',
    public_holidays: 'xx',
    include_pending: 'true',
    work_days: 'mon, wed,  ,fri',
    lucca_api_key: '  secret  ',
  });
  assert.equal(normalized.provider, 'lucca');
  assert.equal(normalized.notify_hour, 23);
  assert.equal(normalized.poll_frequency, 900);
  assert.equal(normalized.timezone, 'Europe/Paris');
  assert.equal(normalized.public_holidays, 'fr');
  assert.equal(normalized.include_pending, true);
  assert.deepEqual(normalized.work_days, ['mon', 'wed', 'fri']);
  assert.equal(normalized.lucca_api_key, 'secret');
});

test('the employee list reads ids, optional names, and drops duplicates and unsafe ids', () => {
  const employees = listEmployees(
    normalizeConfig({ employee_ids: '416, 512:Alice Martin, 416, bad id!, ' }),
  );
  assert.deepEqual(employees, [
    { id: '416', name: null },
    { id: '512', name: 'Alice Martin' },
  ]);
  assert.deepEqual(listEmployees(normalizeConfig({ provider: 'manual' })), [
    { id: 'manual', name: null },
  ]);
});
