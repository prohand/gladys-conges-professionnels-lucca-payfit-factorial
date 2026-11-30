// -----------------------------------------------------------------------------
// Factorial: leaves of one employee, through the Factorial public API.
//
//   GET https://api.factorialhr.com/api/<version>/resources/timeoff/leaves
//       ?employee_ids[]=<id>&from=<from>&to=<to>
//   x-api-key: <API key>
//
// A leave spans `start_on` → `finish_on` (inclusive). `half_day` marks a
// single day taken by half: `beginning_of_day` is the morning,
// `end_of_day` the afternoon. The answer is paginated with a cursor
// (`meta.has_next_page`, `meta.end_cursor`).
// -----------------------------------------------------------------------------

import { toIsoDate } from '../dates.js';
import { STATUSES, leaveFromRange } from '../leaves.js';
import { getJson } from './http.js';

const PROVIDER = 'Factorial';
// Factorial versions its API by date; a version stays served long after the
// next one ships.
export const FACTORIAL_API_URL = 'https://api.factorialhr.com/api/2025-10-01';
const MAX_PAGES = 20;

const DROPPED_STATUSES = ['rejected', 'cancelled', 'canceled', 'declined'];

/** Turn the Factorial leaves into normalized leaves (pure, tested on fixtures). */
export function parseFactorialLeaves(body) {
  const items = Array.isArray(body) ? body : (body?.data ?? []);
  const leaves = [];
  for (const item of items) {
    const status = String(item?.status ?? '').toLowerCase();
    if (DROPPED_STATUSES.includes(status) || item?.deleted_at) {
      continue;
    }
    const approved = item.approved === true || status === 'approved';
    const start = toIsoDate(item.start_on);
    const end = toIsoDate(item.finish_on ?? item.start_on);
    const singleDay = start === end;
    const leave = leaveFromRange({
      id: `factorial:${item.id}`,
      type: item.leave_type_name ?? item.leave_type?.name ?? null,
      status: approved ? STATUSES.APPROVED : STATUSES.PENDING,
      start,
      end,
      endsMorning: singleDay && item.half_day === 'beginning_of_day',
      startsAfternoon: singleDay && item.half_day === 'end_of_day',
    });
    if (leave) {
      leaves.push(leave);
    }
  }
  return leaves;
}

export const factorial = {
  key: 'factorial',
  label: PROVIDER,

  missingConfig(config) {
    return config.factorial_api_key ? [] : ['factorial_api_key'];
  },

  async fetchLeaves(config, employeeId, { from, to }) {
    const leaves = [];
    let cursor = null;
    for (let page = 0; page < MAX_PAGES; page += 1) {
      const query = new URLSearchParams({ 'employee_ids[]': employeeId, from, to });
      if (cursor) {
        query.set('after', cursor);
      }
      const body = await getJson(
        PROVIDER,
        `${FACTORIAL_API_URL}/resources/timeoff/leaves?${query}`,
        {
          'x-api-key': config.factorial_api_key,
        },
      );
      leaves.push(...parseFactorialLeaves(body));
      cursor = body?.meta?.has_next_page ? body.meta.end_cursor : null;
      if (!cursor) {
        break;
      }
    }
    return leaves;
  },
};
