// -----------------------------------------------------------------------------
// Device type: EMPLOYEE LEAVE CALENDAR.
//
// One Gladys device per followed employee. Its features are the answers the
// house needs to adapt the heating and the alarm:
//   - on leave today / tomorrow      (0/1)
//   - working day today / tomorrow   (0/1: scheduled, not a public holiday,
//                                     not a full day of leave)
//   - days until the next leave      (0 while on leave, -1 when none planned)
//   - next leave                     (text: first day → last day, leave type)
//
// The device carries no command: everything is read-only, refreshed by the
// polling (src/service.js).
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
  DEVICE_POLL_FREQUENCIES,
} from '@gladysassistant/integration-sdk';
import { providerOf } from '../providers/index.js';

const DEVICE_TYPE = 'employee';

// Feature keys: part of the feature external ids, never renamed.
export const FEATURES = {
  ON_LEAVE_TODAY: 'on-leave-today',
  ON_LEAVE_TOMORROW: 'on-leave-tomorrow',
  WORKING_DAY_TODAY: 'working-day-today',
  WORKING_DAY_TOMORROW: 'working-day-tomorrow',
  DAYS_UNTIL_NEXT_LEAVE: 'days-until-next-leave',
  NEXT_LEAVE: 'next-leave',
};

// Published when no leave is planned in the fetched horizon.
export const NO_LEAVE_PLANNED = -1;
const MAX_DAYS_UNTIL_NEXT_LEAVE = 400;

/**
 * Platform id of an employee: the provider plus the id the HR service gives
 * them. Never a display name: renaming someone must not orphan their device.
 */
export function platformIdOf(config, employee) {
  return `${config.provider}-${employee.id}`;
}

export function employeeIds(gladys, config, employee) {
  return gladys.externalIds(DEVICE_TYPE, platformIdOf(config, employee));
}

function binaryFeature(ids, key, name) {
  return {
    name,
    external_id: ids.feature(key),
    category: DEVICE_FEATURE_CATEGORIES.SWITCH,
    type: DEVICE_FEATURE_TYPES.SWITCH.BINARY,
    min: 0,
    max: 1,
    // Read-only: Gladys shows the state, the user cannot toggle it.
    read_only: true,
    has_feedback: false,
    keep_history: true,
  };
}

function deviceName(config, employee) {
  if (employee.name) {
    return `Congés ${employee.name}`;
  }
  const provider = providerOf(config);
  return config.provider === 'manual' ? 'Congés' : `Congés ${provider.label} ${employee.id}`;
}

/** The discovery payload of one employee. */
export function buildEmployeeDevice(gladys, config, employee) {
  const ids = employeeIds(gladys, config, employee);
  return {
    name: deviceName(config, employee),
    external_id: ids.device,
    // Polled every minute so the "today"/"tomorrow" states flip right after
    // midnight; the HR service itself is called at the configured interval.
    should_poll: true,
    poll_frequency: DEVICE_POLL_FREQUENCIES.EVERY_MINUTES,
    features: [
      binaryFeature(ids, FEATURES.ON_LEAVE_TODAY, 'On leave today'),
      binaryFeature(ids, FEATURES.ON_LEAVE_TOMORROW, 'On leave tomorrow'),
      binaryFeature(ids, FEATURES.WORKING_DAY_TODAY, 'Working day today'),
      binaryFeature(ids, FEATURES.WORKING_DAY_TOMORROW, 'Working day tomorrow'),
      {
        name: 'Days until next leave',
        external_id: ids.feature(FEATURES.DAYS_UNTIL_NEXT_LEAVE),
        category: DEVICE_FEATURE_CATEGORIES.DURATION,
        type: DEVICE_FEATURE_TYPES.DURATION.INTEGER,
        unit: DEVICE_FEATURE_UNITS.DAYS,
        min: NO_LEAVE_PLANNED,
        max: MAX_DAYS_UNTIL_NEXT_LEAVE,
        read_only: true,
        has_feedback: false,
        keep_history: true,
      },
      {
        name: 'Next leave',
        external_id: ids.feature(FEATURES.NEXT_LEAVE),
        category: DEVICE_FEATURE_CATEGORIES.TEXT,
        type: DEVICE_FEATURE_TYPES.TEXT.TEXT,
        min: 0,
        max: 0,
        read_only: true,
        has_feedback: false,
        keep_history: false,
      },
    ],
  };
}

/** Text of the "Next leave" feature: '2026-12-21 → 2027-01-02 · Congés payés'. */
export function nextLeaveText(next) {
  if (!next) {
    return '-';
  }
  const range = next.start === next.end ? next.start : `${next.start} → ${next.end}`;
  return next.type ? `${range} · ${next.type}` : range;
}

/** The states of one employee's features, from a summary (src/leaves.js). */
export function buildEmployeeStates(gladys, config, employee, summary) {
  const ids = employeeIds(gladys, config, employee);
  const state = (key, value) => ({ device_feature_external_id: ids.feature(key), state: value });
  return [
    state(FEATURES.ON_LEAVE_TODAY, summary.today.onLeave ? 1 : 0),
    state(FEATURES.ON_LEAVE_TOMORROW, summary.tomorrow.onLeave ? 1 : 0),
    state(FEATURES.WORKING_DAY_TODAY, summary.today.workingDay ? 1 : 0),
    state(FEATURES.WORKING_DAY_TOMORROW, summary.tomorrow.workingDay ? 1 : 0),
    state(
      FEATURES.DAYS_UNTIL_NEXT_LEAVE,
      summary.daysUntilNextLeave === null
        ? NO_LEAVE_PLANNED
        : Math.min(summary.daysUntilNextLeave, MAX_DAYS_UNTIL_NEXT_LEAVE),
    ),
    {
      device_feature_external_id: ids.feature(FEATURES.NEXT_LEAVE),
      text: nextLeaveText(summary.next),
    },
  ];
}
