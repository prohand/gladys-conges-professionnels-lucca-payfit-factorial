// -----------------------------------------------------------------------------
// Scene actions (manifest `scene_actions`), registered by index.js with
// `gladys.onSceneAction(key, ...)`.
//
//   - refresh_leaves: read the HR service now (a leave was just approved and
//     the next hourly read is far) and return today's and tomorrow's answers;
//   - check_day: is this day (today + N days) worked, on leave, a holiday?
//     The answer a "wake-up" or "heating" scene gates on.
//
// `fields` arrive resolved and validated by the core; the returned object
// holds the declared `outputs` (scalars only). Throwing fails this action
// only. These actions never fire a scene trigger (a scene could loop).
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { addDays } from './dates.js';

const logger = createLogger({ name: 'scenes' });

const MAX_DAYS_AHEAD = 365;

function pickEmployee(service, deviceId) {
  const employees = service.employees();
  if (employees.length === 0) {
    throw new Error('No employee configured');
  }
  if (!deviceId) {
    return employees[0];
  }
  const employee = employees.find((candidate) => candidate.deviceId === deviceId);
  if (!employee) {
    throw new Error(`Unknown device ${deviceId}`);
  }
  return employee;
}

export const SCENE_ACTIONS = {
  async refresh_leaves(service, { fields }) {
    logger.info(`Scene action refresh_leaves <- ${fields.device ?? 'first employee'}`);
    const employee = pickEmployee(service, fields.device);
    const [result] = await service.refreshAll({ deviceId: employee.deviceId });
    if (result.error) {
      throw result.error;
    }
    const { summary } = result;
    return {
      on_leave_today: summary.today.onLeave,
      on_leave_tomorrow: summary.tomorrow.onLeave,
      working_day_today: summary.today.workingDay,
      working_day_tomorrow: summary.tomorrow.workingDay,
      next_leave_start: summary.next?.start ?? '',
      days_until_next_leave: summary.daysUntilNextLeave ?? -1,
    };
  },

  async check_day(service, { fields }) {
    const employee = pickEmployee(service, fields.device);
    const daysAhead = Math.min(
      MAX_DAYS_AHEAD,
      Math.max(0, Math.round(Number(fields.days_ahead ?? 1)) || 0),
    );
    if (!service.hasData(employee)) {
      // Not read yet (just started): read it once rather than guess.
      await service.leavesOf(employee);
    }
    const date = addDays(service.clock().date, daysAhead);
    const day = service.summaryOf(employee).day(date);
    logger.debug(`Scene action check_day <- ${employee.deviceId} ${date}`);
    return {
      date,
      working_day: day.workingDay,
      on_leave: day.onLeave,
      leave_part: day.leavePart ?? 'none',
      public_holiday: day.holiday ?? '',
    };
  },
};
