import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { DOWNLOADS_WIDGET, formatBytes } from '../src/widgets.js';
import { FEATURE } from '../src/devices/jdownloader.js';
import { setup } from './helpers/setup.js';
import { createFakeMyJDownloader, createInstance, pkg } from './helpers/fakeMyJDownloader.js';

const MB = 1024 * 1024;

function busyServer() {
  return createFakeMyJDownloader({
    instances: [
      createInstance({
        state: 'RUNNING',
        speed: 2 * MB,
        packages: [
          pkg('done', { finished: true, bytesLoaded: 100 * MB }),
          pkg('run', { running: true, bytesLoaded: 25 * MB }),
          pkg('queued'),
          ...Array.from({ length: 10 }, (_, i) => pkg(`more-${i}`)),
        ],
        updateAvailable: true,
      }),
    ],
  });
}

async function getContent(gladys, settings) {
  const ack = await gladys.fake.widgetGet(DOWNLOADS_WIDGET, { settings });
  assert.equal(ack.success, true, ack.error);
  return ack.data.content;
}

test('the downloads content is rendered exactly as sent', async () => {
  const { gladys, ids } = await setup({ server: busyServer() });
  const content = await getContent(gladys, { device: ids().device });
  assert.deepEqual(validateWidgetContent(content), []);
});

test('the downloads list shows the running package first, at most 8', async () => {
  const { gladys, ids } = await setup({ server: busyServer() });
  const content = await getContent(gladys, { device: ids().device });
  const list = content.components.find((c) => c.type === 'card-list');
  assert.equal(list.items.length, 8);
  assert.equal(list.items[0].title, 'Package run');
  assert.equal(list.items[0].subtitle, '25 % · 25.0 MB / 100 MB');
  assert.equal(list.items[0].badge.text.fr, 'En cours');
});

test('the live tiles reference features the device publishes', async () => {
  const { gladys, ids } = await setup({ server: busyServer() });
  const content = await getContent(gladys, { device: ids().device });
  const published = gladys.fake.discoveredDevices[0].features.map((f) => f.external_id);
  const tiles = content.components.filter((c) => c.device_feature);
  assert.ok(tiles.length >= 3);
  for (const tile of tiles) {
    assert.ok(published.includes(tile.device_feature), tile.device_feature);
  }
  assert.ok(tiles.some((t) => t.device_feature === ids().feature(FEATURE.DOWNLOAD_SPEED)));
});

test('every text of the content is translated in the four languages', async () => {
  const { gladys, ids } = await setup({ server: busyServer() });
  const content = await getContent(gladys, { device: ids().device });
  const texts = [];
  const collect = (value) => {
    if (value && typeof value === 'object' && 'en' in value) {
      texts.push(value);
    } else if (value && typeof value === 'object') {
      Object.values(value).forEach(collect);
    }
  };
  collect(content.components);
  assert.ok(texts.length > 5);
  for (const text of texts) {
    assert.deepEqual(Object.keys(text).sort(), ['de', 'en', 'es', 'fr'], JSON.stringify(text));
  }
});

test('running downloads offer pause and stop, stopped ones start', async () => {
  const { gladys, ids } = await setup({ server: busyServer() });
  const actions = async () =>
    (await getContent(gladys, { device: ids().device })).components
      .filter((c) => c.type === 'button')
      .map((c) => c.action.key);
  assert.deepEqual(await actions(), ['pause', 'stop']);
  // A command drops the cached snapshot: the next content reads it again.
  await gladys.fake.widgetAction(DOWNLOADS_WIDGET, 'stop', { device: ids().device }, {});
  assert.deepEqual(await actions(), ['start']);
});

test('a button runs its command and answers a translated toast', async () => {
  const { gladys, server, ids } = await setup();
  const ack = await gladys.fake.widgetAction(
    DOWNLOADS_WIDGET,
    'start',
    { device: ids().device },
    {},
  );
  assert.equal(ack.success, true);
  assert.equal(server.instance('jd-home').state, 'RUNNING');
  assert.equal(ack.data.message.fr, 'Téléchargements lancés');
});

test('an unknown widget action fails, so the user sees the error', async () => {
  const { gladys, ids } = await setup();
  const ack = await gladys.fake.widgetAction(
    DOWNLOADS_WIDGET,
    'format_disk',
    { device: ids().device },
    {},
  );
  assert.equal(ack.success, false);
});

test('an offline JDownloader shows its offline status', async () => {
  const { gladys, server, ids } = await setup();
  server.instance('jd-home').online = false;
  const content = await getContent(gladys, { device: ids().device });
  assert.deepEqual(validateWidgetContent(content), []);
  const status = content.components.find((c) => c.type === 'status');
  assert.equal(status.items[0].value.en, 'Offline');
});

test('without a chosen JDownloader, the widget says so', async () => {
  const { gladys } = await setup();
  const content = await getContent(gladys, {});
  assert.deepEqual(validateWidgetContent(content), []);
  assert.match(content.components[0].text.en, /Choose a JDownloader/);
});

test('a poll nudges the widget', async () => {
  const { gladys, poll } = await setup();
  const before = gladys.fake.widgetRefreshes.length;
  await poll();
  assert.ok(gladys.fake.widgetRefreshes.length > before);
});

test('formatBytes uses binary multiples', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(1536), '1.5 KB');
  assert.equal(formatBytes(250 * MB), '250 MB');
  assert.equal(formatBytes(3 * 1024 * MB), '3.0 GB');
});
