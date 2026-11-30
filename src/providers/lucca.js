// -----------------------------------------------------------------------------
// Lucca (Absences / Figgo): leave days of one user, through the API v3.
//
//   GET https://<instance>.ilucca.net/api/v3/leaves
//       ?leavePeriod.ownerId=<user id>&date=between,<from>,<to>&fields=...
//   Authorization: lucca application=<API key>
//
// Lucca returns one item per HALF day (`isAM`), grouped by `leavePeriod`: one
// period is one leave request. A period not yet confirmed by the manager is
// pending; an inactive item was cancelled.
// -----------------------------------------------------------------------------

import { toIsoDate } from '../dates.js';
import { PARTS, STATUSES } from '../leaves.js';
import { ProviderError, getJson } from './http.js';

const PROVIDER = 'Lucca';
const FIELDS = 'id,date,isAM,isActive,leaveAccount[name],leavePeriod[id,ownerId,isConfirmed]';
const PAGE_SIZE = 1000;

/**
 * The API base URL from what the user typed: 'acme', 'acme.ilucca.net' or
 * 'https://acme.ilucca.net/...' all give 'https://acme.ilucca.net'.
 */
export function luccaBaseUrl(instance) {
  const host = String(instance ?? '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '')
    .toLowerCase();
  if (!host) {
    return null;
  }
  const fullHost = host.includes('.') ? host : `${host}.ilucca.net`;
  // Only Lucca's own domains: the API key must never be sent anywhere else.
  if (!/^[a-z0-9-]+\.(ilucca|ilucca-demo|ilucca-test)\.(net|ch)$/.test(fullHost)) {
    return null;
  }
  return `https://${fullHost}`;
}

/** Turn the Lucca items into normalized leaves (pure, tested on fixtures). */
export function parseLuccaLeaves(body) {
  const items = body?.data?.items ?? body?.items ?? [];
  const periods = new Map();
  for (const item of items) {
    const date = toIsoDate(item?.date);
    if (!date || item.isActive === false) {
      continue;
    }
    const periodId = String(item.leavePeriod?.id ?? item.id);
    if (!periods.has(periodId)) {
      periods.set(periodId, {
        id: `lucca:${periodId}`,
        type: item.leaveAccount?.name ?? null,
        status: item.leavePeriod?.isConfirmed === false ? STATUSES.PENDING : STATUSES.APPROVED,
        halves: new Map(),
      });
    }
    const halves = periods.get(periodId).halves;
    const half = item.isAM === false ? PARTS.AFTERNOON : PARTS.MORNING;
    const known = halves.get(date);
    halves.set(date, known && known !== half ? PARTS.FULL : half);
  }
  return [...periods.values()].map(({ halves, ...leave }) => ({
    ...leave,
    days: [...halves.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, part]) => ({ date, part })),
  }));
}

export const lucca = {
  key: 'lucca',
  label: PROVIDER,

  /** What is missing from the config, as config keys (empty: ready). */
  missingConfig(config) {
    const missing = [];
    if (!luccaBaseUrl(config.lucca_instance)) {
      missing.push('lucca_instance');
    }
    if (!config.lucca_api_key) {
      missing.push('lucca_api_key');
    }
    return missing;
  },

  async fetchLeaves(config, employeeId, { from, to }) {
    const baseUrl = luccaBaseUrl(config.lucca_instance);
    if (!baseUrl) {
      throw new ProviderError(PROVIDER, 0, 'Invalid Lucca instance');
    }
    const query = new URLSearchParams({
      'leavePeriod.ownerId': employeeId,
      date: `between,${from},${to}`,
      fields: FIELDS,
      paging: `0,${PAGE_SIZE}`,
    });
    const body = await getJson(PROVIDER, `${baseUrl}/api/v3/leaves?${query}`, {
      Authorization: `lucca application=${config.lucca_api_key}`,
    });
    return parseLuccaLeaves(body);
  },
};
