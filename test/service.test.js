// The employee devices, the polling and the scene triggers, against the SDK's
// fake Gladys. The HR service is the manual list (local) or a mocked fetch.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DEVICE_POLL_FREQUENCIES } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { normalizeConfig } from '../src/config.js';
import { buildDiscoveredDevices, findEmployee } from '../src/devices/index.js';
import { FEATURES, NO_LEAVE_PLANNED } from '../src/devices/employee.js';
import { LeaveService, TRIGGERS } from '../src/service.js';
import { Store } from '../src/store.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);

// Paris time: 2026-12-18 is a Friday.
const at = (iso) => () => new Date(iso);

function setup({ config = {}, now = at('2026-12-18T10:00:00+01:00'), store = new Store() } = {}) {
  const gladys = createFakeGladys();
  let changes = 0;
  const clock = { now };
  const service = new LeaveService(gladys, {
    store,
    now: () => clock.now(),
    onChange: () => {
      changes += 1;
    },
  });
  service.setConfig(normalizeConfig({ provider: 'manual', ...config }));
  const [employee] = service.employees();
  const feature = (key) => `${employee.deviceId}:${key}`;
  return { gladys, service, employee, feature, clock, changes: () => changes };
}

test('one device per employee, accepted by Gladys, polled every minute', async () => {
  const gladys = createFakeGladys();
  const config = normalizeConfig({
    provider: 'lucca',
    employee_ids: '416, 512:Alice',
    lucca_instance: 'acme',
    lucca_api_key: 'k',
  });
  const devices = buildDiscoveredDevices(gladys, config);
  // The fake checks the payload like the host API (categories, units,
  // poll_frequency, NOT NULL columns of every feature).
  await gladys.publishDiscoveredDevices(devices);
  assert.equal(gladys.fake.discoveredDevices.length, 2);
  assert.equal(devices[1].name, 'Congés Alice');
  assert.equal(devices[0].name, 'Congés Lucca 416');
  for (const device of devices) {
    assert.equal(device.poll_frequency, DEVICE_POLL_FREQUENCIES.EVERY_MINUTES);
    assert.equal(device.should_poll, true);
    for (const feature of device.features) {
      assert.ok(feature.name, 'name');
      assert.ok(Number.isFinite(feature.min) && Number.isFinite(feature.max));
      assert.ok(feature.min <= feature.max);
      assert.equal(feature.read_only, true);
      assert.equal(typeof feature.has_feedback, 'boolean');
    }
  }
  assert.equal(findEmployee(gladys, config, devices[1].external_id).id, '512');
  assert.equal(findEmployee(gladys, config, 'ext:test-integration:other'), undefined);
});

test('external ids rest on the provider and employee id, never on the display name', () => {
  const gladys = createFakeGladys();
  const named = buildDiscoveredDevices(gladys, normalizeConfig({ employee_ids: '512:Alice' }));
  const renamed = buildDiscoveredDevices(gladys, normalizeConfig({ employee_ids: '512:Alicia' }));
  assert.equal(named[0].external_id, renamed[0].external_id);
  assert.equal(named[0].external_id, 'ext:test-integration:employee:lucca-512');
});

test('a poll publishes today, tomorrow and the next leave', async () => {
  const { gladys, service, employee, feature } = setup({
    config: { manual_leaves: '2026-12-21..2026-12-24' },
  });
  assert.equal(await service.poll(employee.deviceId), true);
  assert.equal(gladys.fake.lastState(feature(FEATURES.ON_LEAVE_TODAY)), 0);
  assert.equal(gladys.fake.lastState(feature(FEATURES.ON_LEAVE_TOMORROW)), 0, 'Saturday');
  assert.equal(gladys.fake.lastState(feature(FEATURES.WORKING_DAY_TODAY)), 1);
  assert.equal(gladys.fake.lastState(feature(FEATURES.WORKING_DAY_TOMORROW)), 0);
  assert.equal(gladys.fake.lastState(feature(FEATURES.DAYS_UNTIL_NEXT_LEAVE)), 3);
  assert.equal(gladys.fake.lastState(feature(FEATURES.NEXT_LEAVE)), '2026-12-21 → 2026-12-24');
  assert.equal(gladys.fake.connectionStatus.connected, true);
});

test('an unchanged poll sends nothing again; midnight flips the states without a new read', async () => {
  const { gladys, service, employee, feature, clock } = setup({
    config: { manual_leaves: '2026-12-21' },
    now: at('2026-12-20T23:59:00+01:00'),
  });
  await service.poll(employee.deviceId);
  const sent = gladys.fake.states.length;
  await service.poll(employee.deviceId);
  assert.equal(gladys.fake.states.length, sent, 'nothing changed, nothing sent');

  clock.now = at('2026-12-21T00:01:00+01:00');
  await service.poll(employee.deviceId);
  assert.equal(gladys.fake.lastState(feature(FEATURES.ON_LEAVE_TODAY)), 1);
  assert.equal(gladys.fake.lastState(feature(FEATURES.DAYS_UNTIL_NEXT_LEAVE)), 0);
});

test('no leave planned publishes -1 and a dash', async () => {
  const { gladys, service, employee, feature } = setup();
  await service.poll(employee.deviceId);
  assert.equal(gladys.fake.lastState(feature(FEATURES.DAYS_UNTIL_NEXT_LEAVE)), NO_LEAVE_PLANNED);
  assert.equal(gladys.fake.lastState(feature(FEATURES.NEXT_LEAVE)), '-');
});

test('a poll of an unknown device is ignored', async () => {
  const { service } = setup();
  assert.equal(await service.poll('ext:test-integration:employee:gone'), false);
});

test('the HR service is read at the configured interval, not on every poll', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => ({
    ok: true,
    status: 200,
    json: async () => ({ data: [] }),
  }));
  const { service, employee, clock } = setup({
    config: {
      provider: 'factorial',
      factorial_api_key: 'k',
      employee_ids: '7',
      poll_frequency: 3600,
    },
  });
  await service.poll(employee.deviceId);
  clock.now = at('2026-12-18T10:30:00+01:00');
  await service.poll(employee.deviceId);
  assert.equal(fetchMock.mock.callCount(), 1, 'cached for an hour');
  clock.now = at('2026-12-18T11:00:00+01:00');
  await service.poll(employee.deviceId);
  assert.equal(fetchMock.mock.callCount(), 2, 'read again after an hour');
});

test('a failed read reports the reason and keeps the last states', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => ({
    ok: false,
    status: 401,
    json: async () => ({}),
  }));
  const { gladys, service, employee } = setup({
    config: { provider: 'factorial', factorial_api_key: 'secret-key', employee_ids: '7' },
  });
  await service.poll(employee.deviceId);
  assert.equal(gladys.fake.states.length, 0, 'never publish a guess');
  const status = gladys.fake.connectionStatus;
  assert.equal(status.connected, false);
  assert.match(status.message.en, /refused the API key/);
  assert.ok(status.message.fr && status.message.de && status.message.es);
  assert.ok(!JSON.stringify(status).includes('secret-key'));
});

test('a missing credential is reported at startup', async () => {
  const { gladys, service } = setup({ config: { provider: 'payfit', employee_ids: '1' } });
  await service.reportInitialStatus();
  assert.match(gladys.fake.connectionStatus.message.en, /payfit_company_id, payfit_api_key/);
});

test('no employee configured is reported at startup', async () => {
  const { gladys, service } = setup({ config: { provider: 'lucca' } });
  assert.equal(service.employees().length, 0);
  await service.reportInitialStatus();
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.match(gladys.fake.connectionStatus.message.en, /employee id/);
});

test('leave_added fires for a leave created after the first read only', async () => {
  const { gladys, service, employee } = setup({ config: { manual_leaves: '2026-12-21' } });
  await service.poll(employee.deviceId);
  assert.equal(gladys.fake.sceneEvents.length, 0, 'the first read is a silent baseline');

  service.setConfig(
    normalizeConfig({ provider: 'manual', manual_leaves: '2026-12-21, 2027-02-15..2027-02-19' }),
  );
  await service.poll(employee.deviceId);
  const added = gladys.fake.sceneEvents.filter((event) => event.key === TRIGGERS.LEAVE_ADDED);
  assert.equal(added.length, 1);
  assert.deepEqual(added[0].data, {
    device: employee.deviceId,
    start_date: '2027-02-15',
    end_date: '2027-02-19',
    days: 5,
    leave_type: null,
    status: 'approved',
  });

  await service.poll(employee.deviceId);
  assert.equal(
    gladys.fake.sceneEvents.filter((event) => event.key === TRIGGERS.LEAVE_ADDED).length,
    1,
    'fired once',
  );
});

test('leave_starting fires once, the evening before, at the configured hour', async () => {
  const { gladys, service, employee, clock } = setup({
    config: { manual_leaves: '2026-12-21..2026-12-24', notify_hour: 18 },
    now: at('2026-12-20T17:00:00+01:00'),
  });
  await service.poll(employee.deviceId);
  assert.equal(gladys.fake.sceneEvents.length, 0, 'too early');

  clock.now = at('2026-12-20T18:00:00+01:00');
  await service.poll(employee.deviceId);
  await service.poll(employee.deviceId);
  const starting = gladys.fake.sceneEvents.filter((event) => event.key === TRIGGERS.LEAVE_STARTING);
  assert.equal(starting.length, 1);
  assert.deepEqual(starting[0].data, {
    device: employee.deviceId,
    start_date: '2026-12-21',
    end_date: '2026-12-24',
    days: 4,
    leave_type: null,
    first_day_part: 'full',
    return_date: '2026-12-28',
  });
});

test('back_to_work fires the evening before the first working day, after a weekend', async () => {
  const { gladys, service, employee } = setup({
    config: { manual_leaves: '2026-12-21..2026-12-24' },
    now: at('2026-12-27T20:00:00+01:00'),
  });
  await service.poll(employee.deviceId);
  const back = gladys.fake.sceneEvents.filter((event) => event.key === TRIGGERS.BACK_TO_WORK);
  assert.equal(back.length, 1);
  assert.deepEqual(back[0].data, {
    device: employee.deviceId,
    return_date: '2026-12-28',
    start_date: '2026-12-21',
    end_date: '2026-12-24',
    days: 4,
  });
});

test('the reminders survive a restart through the /data store', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'conges-'));
  try {
    const path = join(dir, 'state.json');
    const options = {
      config: { manual_leaves: '2026-12-21..2026-12-24' },
      now: at('2026-12-20T19:00:00+01:00'),
    };
    const first = setup({ ...options, store: new Store(path) });
    await first.service.poll(first.employee.deviceId);
    assert.equal(first.gladys.fake.sceneEvents.length, 1);
    assert.ok(JSON.parse(await readFile(path, 'utf8')).fired);

    const store = new Store(path);
    await store.load();
    const second = setup({ ...options, store });
    await second.service.poll(second.employee.deviceId);
    assert.equal(second.gladys.fake.sceneEvents.length, 0, 'not fired twice after a restart');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('every fired event only carries keys its trigger declares', async () => {
  const { gladys, service, employee } = setup({
    config: { manual_leaves: '2026-12-21..2026-12-24' },
    now: at('2026-12-20T19:00:00+01:00'),
  });
  await service.poll(employee.deviceId);
  service.setConfig(
    normalizeConfig({ provider: 'manual', manual_leaves: '2026-12-21..2026-12-24, 2027-01-11' }),
  );
  await service.poll(employee.deviceId);
  const keys = new Set(gladys.fake.sceneEvents.map((event) => event.key));
  assert.ok(keys.has(TRIGGERS.LEAVE_STARTING) && keys.has(TRIGGERS.LEAVE_ADDED));
  for (const { key, data } of gladys.fake.sceneEvents) {
    const trigger = manifest.scene_triggers.find((entry) => entry.key === key);
    const declared = [...trigger.fields, ...trigger.variables].map((entry) => entry.key);
    for (const [name, value] of Object.entries(data)) {
      assert.ok(declared.includes(name), `${key}: data.${name} is not declared`);
      assert.ok(value === null || typeof value !== 'object', `${key}: data.${name} is flat`);
    }
  }
});

test('the widget is nudged when what it shows changes, not on every poll', async () => {
  const { service, employee, changes, clock } = setup({
    config: { manual_leaves: '2026-12-21' },
    now: at('2026-12-20T10:00:00+01:00'),
  });
  await service.poll(employee.deviceId);
  await service.poll(employee.deviceId);
  assert.equal(changes(), 1);
  clock.now = at('2026-12-21T00:01:00+01:00');
  await service.poll(employee.deviceId);
  assert.equal(changes(), 2, 'a new day is a change');
});
