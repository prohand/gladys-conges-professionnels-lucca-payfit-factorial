// -----------------------------------------------------------------------------
// Integration configuration.
//
// The configuration is filled in by the user in Gladys, from the `config_schema`
// declared in `gladys-assistant-integration.json`. The SDK fetches it
// (`gladys.getConfig()`) and notifies every change (`gladys.onConfigUpdated()`).
//
// This module provides the defaults and normalizes the received object, so the
// rest of the code never deals with `undefined`, strings typed in a number
// field or an unknown option.
// -----------------------------------------------------------------------------

import { WEEKDAYS, isValidTimeZone } from './dates.js';
import { HOLIDAY_CALENDARS } from './holidays.js';

// Values of the `provider` select: stored by users, never renamed.
export const PROVIDERS = {
  LUCCA: 'lucca',
  PAYFIT: 'payfit',
  FACTORIAL: 'factorial',
  MANUAL: 'manual',
};

// Defaults: they MUST stay equal to the `default` values of the manifest
// `config_schema` (checked by test/manifest.test.js).
export const DEFAULT_CONFIG = {
  provider: PROVIDERS.LUCCA,
  lucca_instance: '',
  lucca_api_key: '',
  payfit_company_id: '',
  payfit_api_key: '',
  factorial_api_key: '',
  employee_ids: '',
  manual_leaves: '',
  include_pending: false,
  work_days: ['mon', 'tue', 'wed', 'thu', 'fri'],
  public_holidays: 'fr',
  timezone: 'Europe/Paris',
  notify_hour: 18,
  // Seconds between two reads of the HR service. Gladys polls the devices once
  // a minute (to follow midnight); the service itself is called at this pace.
  poll_frequency: 3600,
};

const MIN_POLL_FREQUENCY = 900;
const MAX_POLL_FREQUENCY = 86400;

function clampNumber(value, fallback, min, max) {
  const number = Number(value);
  if (value === '' || value === null || !Number.isFinite(number)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.round(number)));
}

function trimmed(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizeWorkDays(value) {
  // A multi_select arrives as an array; tolerate a comma-separated string.
  const list = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : null;
  if (!list) {
    return [...DEFAULT_CONFIG.work_days];
  }
  const days = list.map((day) => String(day).trim().toLowerCase());
  return WEEKDAYS.filter((day) => days.includes(day));
}

/**
 * Merge the user config with the defaults, with the right types.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const provider = Object.values(PROVIDERS).includes(raw.provider)
    ? raw.provider
    : DEFAULT_CONFIG.provider;
  const timezone = trimmed(raw.timezone);
  return {
    ...DEFAULT_CONFIG,
    provider,
    lucca_instance: trimmed(raw.lucca_instance),
    lucca_api_key: trimmed(raw.lucca_api_key),
    payfit_company_id: trimmed(raw.payfit_company_id),
    payfit_api_key: trimmed(raw.payfit_api_key),
    factorial_api_key: trimmed(raw.factorial_api_key),
    employee_ids: trimmed(raw.employee_ids),
    manual_leaves: typeof raw.manual_leaves === 'string' ? raw.manual_leaves : '',
    include_pending: raw.include_pending === true || raw.include_pending === 'true',
    work_days:
      raw.work_days === undefined
        ? [...DEFAULT_CONFIG.work_days]
        : normalizeWorkDays(raw.work_days),
    public_holidays: HOLIDAY_CALENDARS.includes(raw.public_holidays)
      ? raw.public_holidays
      : DEFAULT_CONFIG.public_holidays,
    timezone: timezone && isValidTimeZone(timezone) ? timezone : DEFAULT_CONFIG.timezone,
    notify_hour: clampNumber(raw.notify_hour, DEFAULT_CONFIG.notify_hour, 0, 23),
    poll_frequency: clampNumber(
      raw.poll_frequency,
      DEFAULT_CONFIG.poll_frequency,
      MIN_POLL_FREQUENCY,
      MAX_POLL_FREQUENCY,
    ),
  };
}

/**
 * The employees to follow, one Gladys device each.
 *
 * `employee_ids` lists the ids the HR service gives its employees, separated
 * by commas, each optionally followed by a display name: `416, 512:Alice`.
 * The manual mode has a single, fixed "employee".
 * @returns {{ id: string, name: string | null }[]}
 */
export function listEmployees(config) {
  if (config.provider === PROVIDERS.MANUAL) {
    return [{ id: 'manual', name: null }];
  }
  const seen = new Set();
  const employees = [];
  for (const entry of config.employee_ids.split(/[,;\n]/)) {
    const [rawId, ...rawName] = entry.split(':');
    const id = rawId.trim();
    // The id becomes part of an external id: keep it to safe characters.
    if (!id || !/^[A-Za-z0-9._-]{1,64}$/.test(id) || seen.has(id)) {
      continue;
    }
    seen.add(id);
    const name = rawName.join(':').trim();
    employees.push({ id, name: name || null });
  }
  return employees;
}
