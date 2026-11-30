// Scene actions, the dashboard widget and the Configuration screen action,
// driven through the SDK's fake Gladys like the core would.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { ACTIONS } from '../src/actions.js';
import { normalizeConfig } from '../src/config.js';
import { buildDiscoveredDevices } from '../src/devices/index.js';
import { SCENE_ACTIONS } from '../src/scenes.js';
import { LeaveService } from '../src/service.js';
import { Store } from '../src/store.js';
import { LEAVE_OVERVIEW_WIDGET, WIDGETS, WIDGET_ACTIONS, refreshWidgets } from '../src/widgets.js';

// Wire a fake Gladys the way index.js wires the real one.
function setup(config = {}, now = '2026-12-18T10:00:00+01:00') {
  const gladys = createFakeGladys();
  const service = new LeaveService(gladys, { store: new Store(), now: () => new Date(now) });
  service.setConfig(normalizeConfig({ provider: 'manual', ...config }));
  for (const [key, handler] of Object.entries(ACTIONS)) {
    gladys.onAction(key, (fields) => handler(service, { fields }));
  }
  for (const [key, handler] of Object.entries(SCENE_ACTIONS)) {
    gladys.onSceneAction(key, (fields) => handler(service, { fields }));
  }
  for (const [key, widget] of Object.entries(WIDGETS)) {
    gladys.onWidgetGet(key, (request) => widget.get(service, request));
    gladys.onWidgetAction(key, (actionKey, params, { settings }) =>
      widget.action(service, { actionKey, params, settings }),
    );
  }
  const [employee] = service.employees();
  return { gladys, service, employee };
}

test('refresh_leaves reads the service and returns the declared outputs', async () => {
  const { gladys, employee } = setup({ manual_leaves: '2026-12-21..2026-12-24' });
  const ack = await gladys.fake.sceneAction('refresh_leaves', { device: employee.deviceId });
  assert.equal(ack.success, true);
  assert.deepEqual(ack.data.outputs, {
    on_leave_today: false,
    on_leave_tomorrow: false,
    working_day_today: true,
    working_day_tomorrow: false,
    next_leave_start: '2026-12-21',
    days_until_next_leave: 3,
  });
  assert.equal(gladys.fake.sceneEvents.length, 0, 'an action never fires a trigger');
  assert.ok(gladys.fake.states.length > 0, 'the states follow the read');
});

test('refresh_leaves defaults to the first employee and fails on an unknown one', async () => {
  const { gladys } = setup();
  assert.equal((await gladys.fake.sceneAction('refresh_leaves', {})).success, true);
  const ack = await gladys.fake.sceneAction('refresh_leaves', { device: 'ext:test-integration:x' });
  assert.equal(ack.success, false);
});

test('refresh_leaves fails the action when the HR service refuses', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => ({
    ok: false,
    status: 503,
    json: async () => ({}),
  }));
  const { gladys } = setup({ provider: 'factorial', factorial_api_key: 'k', employee_ids: '1' });
  const ack = await gladys.fake.sceneAction('refresh_leaves', {});
  assert.equal(ack.success, false);
  assert.match(ack.error, /HTTP 503/);
});

test('check_day answers for any day ahead', async () => {
  const { gladys, employee } = setup({ manual_leaves: '2026-12-21, 2026-12-22 am' });
  const check = async (days_ahead) =>
    (await gladys.fake.sceneAction('check_day', { device: employee.deviceId, days_ahead })).data
      .outputs;
  assert.deepEqual(await check(0), {
    date: '2026-12-18',
    working_day: true,
    on_leave: false,
    leave_part: 'none',
    public_holiday: '',
  });
  assert.equal((await check(1)).working_day, false, 'Saturday');
  assert.deepEqual(await check(3), {
    date: '2026-12-21',
    working_day: false,
    on_leave: true,
    leave_part: 'full',
    public_holiday: '',
  });
  assert.equal((await check(4)).leave_part, 'morning');
  assert.equal((await check(4)).working_day, true, 'a half day is still worked');
  assert.equal((await check(7)).public_holiday, 'Christmas Day');
});

test('the widget content is rendered exactly as sent, in every state', async () => {
  const withLeave = setup({ manual_leaves: '2026-12-21..2026-12-24, 2027-02-15' });
  await withLeave.service.poll(withLeave.employee.deviceId);
  const empty = setup();
  await empty.service.poll(empty.employee.deviceId);
  const unread = setup({ provider: 'lucca', employee_ids: '1' });
  const nobody = setup({ provider: 'lucca' });
  for (const { gladys } of [withLeave, empty, unread, nobody]) {
    for (const language of ['en', 'fr', 'de', 'es']) {
      const ack = await gladys.fake.widgetGet(LEAVE_OVERVIEW_WIDGET, {
        settings: {},
        language,
        units: 'metric',
      });
      assert.equal(ack.success, true);
      assert.deepEqual(validateWidgetContent(ack.data.content), []);
    }
  }
});

test('the widget lists the upcoming leave and binds its tile to a published feature', async () => {
  const { gladys, service, employee } = setup({ manual_leaves: '2026-12-21..2026-12-24' });
  await service.poll(employee.deviceId);
  const { content } = (
    await gladys.fake.widgetGet(LEAVE_OVERVIEW_WIDGET, {
      settings: { device: employee.deviceId },
      language: 'fr',
      units: 'metric',
    })
  ).data;
  const list = content.components.find((component) => component.type === 'card-list');
  assert.equal(list.items.length, 1);
  assert.equal(list.items[0].date, '2026-12-21');
  const features = buildDiscoveredDevices(gladys, service.config).flatMap((device) =>
    device.features.map((feature) => feature.external_id),
  );
  const tile = content.components.find((component) => component.device_feature);
  assert.ok(features.includes(tile.device_feature));
});

test('the widget refresh button reads the service and answers a short toast', async () => {
  const { gladys, employee } = setup({ manual_leaves: '2026-12-21' });
  const ack = await gladys.fake.widgetAction(
    LEAVE_OVERVIEW_WIDGET,
    WIDGET_ACTIONS.REFRESH,
    { device: employee.deviceId },
    { settings: {} },
  );
  assert.equal(ack.success, true);
  for (const language of ['en', 'fr', 'de', 'es']) {
    assert.ok(ack.data.message[language].length <= 200);
  }
  const unknown = await gladys.fake.widgetAction(
    LEAVE_OVERVIEW_WIDGET,
    'nope',
    {},
    { settings: {} },
  );
  assert.equal(unknown.success, false);
});

test('refreshWidgets nudges every declared widget', () => {
  const gladys = createFakeGladys();
  refreshWidgets(gladys);
  assert.deepEqual(gladys.fake.widgetRefreshes, [LEAVE_OVERVIEW_WIDGET]);
});

test('test_connection reports what was read, or what is missing', async () => {
  const ok = setup({ manual_leaves: '2026-12-21, nonsense' });
  const message = (await ok.gladys.fake.action('test_connection', {})).data.message;
  assert.match(message.en, /1 employee\(s\), 1 upcoming leave period/);
  assert.match(message.en, /nonsense/);
  assert.ok(message.fr && message.de && message.es);

  const missing = setup({ provider: 'lucca', employee_ids: '1' });
  const missingMessage = (await missing.gladys.fake.action('test_connection', {})).data.message;
  assert.match(missingMessage.en, /lucca_instance, lucca_api_key/);

  const nobody = setup({ provider: 'lucca' });
  assert.match(
    (await nobody.gladys.fake.action('test_connection', {})).data.message.en,
    /employee id/,
  );
});
