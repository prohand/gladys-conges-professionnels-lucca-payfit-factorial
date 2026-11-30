// -----------------------------------------------------------------------------
// PayFit: absences of one collaborator, through the PayFit partner API.
//
//   GET https://partner-api.payfit.com/companies/<company id>/absences
//       ?collaboratorId=<id>&startDate=<from>&endDate=<to>&maxResults=...
//   Authorization: Bearer <API key>
//
// An absence spans `startDate` → `endDate`, each one a date plus a `moment`
// of the day: starting at `middle-of-day` means the first day is off from noon,
// ending at `middle-of-day` means the last day is off until noon. The answer
// is paginated with `meta.nextPageToken`.
// -----------------------------------------------------------------------------

import { toIsoDate } from '../dates.js';
import { STATUSES, leaveFromRange } from '../leaves.js';
import { ProviderError, getJson } from './http.js';

const PROVIDER = 'PayFit';
const BASE_URL = 'https://partner-api.payfit.com';
const PAGE_SIZE = 100;
const MAX_PAGES = 20;

// Refused, cancelled or deleted requests are no leave at all.
const DROPPED_STATUSES = ['cancelled', 'canceled', 'rejected', 'refused', 'declined', 'deleted'];
const PENDING_STATUSES = ['pending', 'requested', 'submitted', 'waiting', 'to_approve'];

function readBound(bound) {
  // `{ date, moment }`, or a plain date string.
  if (typeof bound === 'string') {
    return { date: toIsoDate(bound), moment: null };
  }
  return { date: toIsoDate(bound?.date), moment: bound?.moment ?? null };
}

/** Turn the PayFit absences into normalized leaves (pure, tested on fixtures). */
export function parsePayfitAbsences(body) {
  const absences = body?.absences ?? body?.data ?? [];
  const leaves = [];
  for (const absence of absences) {
    const status = String(absence?.status ?? '').toLowerCase();
    if (DROPPED_STATUSES.includes(status)) {
      continue;
    }
    const start = readBound(absence.startDate);
    const end = readBound(absence.endDate ?? absence.startDate);
    const leave = leaveFromRange({
      id: `payfit:${absence.id}`,
      type: absence.type ?? absence.absenceType ?? null,
      status: PENDING_STATUSES.includes(status) ? STATUSES.PENDING : STATUSES.APPROVED,
      start: start.date,
      end: end.date,
      startsAfternoon: start.moment === 'middle-of-day',
      endsMorning: end.moment === 'middle-of-day',
    });
    if (leave) {
      leaves.push(leave);
    }
  }
  return leaves;
}

export const payfit = {
  key: 'payfit',
  label: PROVIDER,

  missingConfig(config) {
    const missing = [];
    if (!/^[A-Za-z0-9_-]+$/.test(config.payfit_company_id)) {
      missing.push('payfit_company_id');
    }
    if (!config.payfit_api_key) {
      missing.push('payfit_api_key');
    }
    return missing;
  },

  async fetchLeaves(config, employeeId, { from, to }) {
    if (!/^[A-Za-z0-9_-]+$/.test(config.payfit_company_id)) {
      throw new ProviderError(PROVIDER, 0, 'Invalid PayFit company id');
    }
    const leaves = [];
    let pageToken = null;
    for (let page = 0; page < MAX_PAGES; page += 1) {
      const query = new URLSearchParams({
        collaboratorId: employeeId,
        startDate: from,
        endDate: to,
        maxResults: String(PAGE_SIZE),
      });
      if (pageToken) {
        query.set('nextPageToken', pageToken);
      }
      const body = await getJson(
        PROVIDER,
        `${BASE_URL}/companies/${encodeURIComponent(config.payfit_company_id)}/absences?${query}`,
        { Authorization: `Bearer ${config.payfit_api_key}` },
      );
      leaves.push(...parsePayfitAbsences(body));
      pageToken = body?.meta?.nextPageToken;
      if (!pageToken) {
        break;
      }
    }
    return leaves;
  },
};
