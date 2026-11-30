// HR providers: the answers of Lucca, PayFit and Factorial are fixtures, and
// `fetch` is mocked: the tests never touch the network.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig } from '../src/config.js';
import { PARTS, STATUSES } from '../src/leaves.js';
import { PROVIDER_REGISTRY, ProviderError } from '../src/providers/index.js';
import { lucca, luccaBaseUrl, parseLuccaLeaves } from '../src/providers/lucca.js';
import { parsePayfitAbsences, payfit } from '../src/providers/payfit.js';
import { factorial, parseFactorialLeaves } from '../src/providers/factorial.js';

const range = { from: '2026-11-01', to: '2027-12-01' };

function jsonResponse(body, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

test('the Lucca address is read from what the user typed, Lucca domains only', () => {
  assert.equal(luccaBaseUrl('acme'), 'https://acme.ilucca.net');
  assert.equal(luccaBaseUrl('https://Acme.ilucca.net/home'), 'https://acme.ilucca.net');
  assert.equal(luccaBaseUrl('acme.ilucca.ch'), 'https://acme.ilucca.ch');
  assert.equal(luccaBaseUrl('evil.example.com'), null, 'the key never leaves Lucca');
  assert.equal(luccaBaseUrl(''), null);
});

test('Lucca half days are grouped by leave period', () => {
  const leaves = parseLuccaLeaves({
    data: {
      items: [
        {
          date: '2026-12-21T00:00:00',
          isAM: true,
          leavePeriod: { id: 7 },
          leaveAccount: { name: 'CP' },
        },
        { date: '2026-12-21T00:00:00', isAM: false, leavePeriod: { id: 7 } },
        { date: '2026-12-22T00:00:00', isAM: true, leavePeriod: { id: 7 } },
        { date: '2027-01-05T00:00:00', isAM: false, leavePeriod: { id: 8, isConfirmed: false } },
        { date: '2027-01-06T00:00:00', isAM: true, isActive: false, leavePeriod: { id: 9 } },
      ],
    },
  });
  assert.equal(leaves.length, 2, 'the inactive (cancelled) item is dropped');
  assert.deepEqual(leaves[0], {
    id: 'lucca:7',
    type: 'CP',
    status: STATUSES.APPROVED,
    days: [
      { date: '2026-12-21', part: PARTS.FULL },
      { date: '2026-12-22', part: PARTS.MORNING },
    ],
  });
  assert.equal(leaves[1].status, STATUSES.PENDING);
  assert.deepEqual(leaves[1].days, [{ date: '2027-01-05', part: PARTS.AFTERNOON }]);
});

test('Lucca is called with the application key header and the date window', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () =>
    jsonResponse({ data: { items: [] } }),
  );
  const config = normalizeConfig({ lucca_instance: 'acme', lucca_api_key: 'k3y' });
  assert.deepEqual(await lucca.fetchLeaves(config, '416', range), []);
  const [url, options] = fetchMock.mock.calls[0].arguments;
  const parsed = new URL(url);
  assert.equal(parsed.origin + parsed.pathname, 'https://acme.ilucca.net/api/v3/leaves');
  assert.equal(parsed.searchParams.get('leavePeriod.ownerId'), '416');
  assert.equal(parsed.searchParams.get('date'), 'between,2026-11-01,2027-12-01');
  assert.equal(options.headers.Authorization, 'lucca application=k3y');
});

test('a refused key is an authentication error that never carries the key', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => jsonResponse({}, 401));
  const config = normalizeConfig({ lucca_instance: 'acme', lucca_api_key: 'top-secret' });
  await assert.rejects(lucca.fetchLeaves(config, '416', range), (err) => {
    assert.ok(err instanceof ProviderError);
    assert.equal(err.isAuthError, true);
    assert.ok(!err.message.includes('top-secret'));
    return true;
  });
});

test('a network failure is a ProviderError with status 0', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('ECONNRESET');
  });
  const config = normalizeConfig({ provider: 'factorial', factorial_api_key: 'k' });
  await assert.rejects(factorial.fetchLeaves(config, '1', range), (err) => err.status === 0);
});

test('PayFit absences read their moments of the day and their status', () => {
  const leaves = parsePayfitAbsences({
    absences: [
      {
        id: 'a1',
        type: 'paid_leave',
        status: 'approved',
        startDate: { date: '2026-12-23', moment: 'middle-of-day' },
        endDate: { date: '2026-12-24', moment: 'end-of-day' },
      },
      { id: 'a2', status: 'pending', startDate: '2027-02-01', endDate: '2027-02-01' },
      { id: 'a3', status: 'cancelled', startDate: '2027-03-01', endDate: '2027-03-01' },
    ],
  });
  assert.equal(leaves.length, 2);
  assert.deepEqual(leaves[0].days, [
    { date: '2026-12-23', part: PARTS.AFTERNOON },
    { date: '2026-12-24', part: PARTS.FULL },
  ]);
  assert.equal(leaves[0].type, 'paid_leave');
  assert.equal(leaves[1].status, STATUSES.PENDING);
});

test('PayFit follows the page token with a Bearer key', async (t) => {
  const pages = [
    {
      absences: [{ id: 'a', startDate: '2026-12-21', endDate: '2026-12-21' }],
      meta: { nextPageToken: 'p2' },
    },
    { absences: [{ id: 'b', startDate: '2026-12-22', endDate: '2026-12-22' }], meta: {} },
  ];
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => jsonResponse(pages.shift()));
  const config = normalizeConfig({
    provider: 'payfit',
    payfit_company_id: 'c1',
    payfit_api_key: 'k',
  });
  const leaves = await payfit.fetchLeaves(config, 'col-1', range);
  assert.deepEqual(
    leaves.map((leave) => leave.id),
    ['payfit:a', 'payfit:b'],
  );
  const [firstUrl, options] = fetchMock.mock.calls[0].arguments;
  assert.ok(firstUrl.startsWith('https://partner-api.payfit.com/companies/c1/absences?'));
  assert.equal(new URL(firstUrl).searchParams.get('collaboratorId'), 'col-1');
  assert.equal(options.headers.Authorization, 'Bearer k');
  assert.equal(
    new URL(fetchMock.mock.calls[1].arguments[0]).searchParams.get('nextPageToken'),
    'p2',
  );
});

test('Factorial leaves read their half day and approval', () => {
  const leaves = parseFactorialLeaves({
    data: [
      {
        id: 1,
        start_on: '2026-12-21',
        finish_on: '2026-12-24',
        approved: true,
        leave_type_name: 'Vacaciones',
      },
      {
        id: 2,
        start_on: '2027-01-08',
        finish_on: '2027-01-08',
        half_day: 'beginning_of_day',
        approved: true,
      },
      { id: 3, start_on: '2027-02-01', finish_on: '2027-02-01', approved: false },
      { id: 4, start_on: '2027-03-01', finish_on: '2027-03-01', status: 'rejected' },
    ],
  });
  assert.equal(leaves.length, 3);
  assert.equal(leaves[0].days.length, 4);
  assert.equal(leaves[0].type, 'Vacaciones');
  assert.deepEqual(leaves[1].days, [{ date: '2027-01-08', part: PARTS.MORNING }]);
  assert.equal(leaves[2].status, STATUSES.PENDING);
});

test('Factorial follows the cursor with the x-api-key header', async (t) => {
  const pages = [
    {
      data: [{ id: 1, start_on: '2026-12-21', finish_on: '2026-12-21', approved: true }],
      meta: { has_next_page: true, end_cursor: 'c2' },
    },
    { data: [], meta: { has_next_page: false } },
  ];
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => jsonResponse(pages.shift()));
  const config = normalizeConfig({ provider: 'factorial', factorial_api_key: 'fk' });
  const leaves = await factorial.fetchLeaves(config, '99', range);
  assert.equal(leaves.length, 1);
  const [url, options] = fetchMock.mock.calls[0].arguments;
  assert.equal(new URL(url).searchParams.get('employee_ids[]'), '99');
  assert.equal(options.headers['x-api-key'], 'fk');
  assert.equal(new URL(fetchMock.mock.calls[1].arguments[0]).searchParams.get('after'), 'c2');
});

test('every provider says which config keys are missing', () => {
  const empty = normalizeConfig();
  assert.deepEqual(PROVIDER_REGISTRY.lucca.missingConfig(empty), [
    'lucca_instance',
    'lucca_api_key',
  ]);
  assert.deepEqual(PROVIDER_REGISTRY.payfit.missingConfig(empty), [
    'payfit_company_id',
    'payfit_api_key',
  ]);
  assert.deepEqual(PROVIDER_REGISTRY.factorial.missingConfig(empty), ['factorial_api_key']);
  assert.deepEqual(PROVIDER_REGISTRY.manual.missingConfig(empty), []);
});

test('the manual provider reads the config, never the network', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('no network expected');
  });
  const config = normalizeConfig({ provider: 'manual', manual_leaves: '2026-12-24' });
  const leaves = await PROVIDER_REGISTRY.manual.fetchLeaves(config, 'manual', range);
  assert.equal(leaves.length, 1);
  assert.equal(fetchMock.mock.callCount(), 0);
});
