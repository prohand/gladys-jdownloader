import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEVICE_POLL_FREQUENCIES } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { createPoller } from '../src/devices/index.js';
import {
  FEATURE,
  buildDevice,
  buildStates,
  featureKey,
  jdIdFromExternalId,
} from '../src/devices/jdownloader.js';
import { normalizeConfig } from '../src/config.js';

const gladys = createFakeGladys();
const JD = { id: '9f8e7d6c5b4a', name: 'Home' };

test('Gladys accepts the discovery payload', async () => {
  // The SDK fake checks the payload like the host API does: external_id
  // prefix, known category/type/unit, poll_frequency, and the NOT NULL
  // columns of every feature.
  const fresh = createFakeGladys();
  await fresh.publishDiscoveredDevices([
    buildDevice(fresh, JD),
    buildDevice(fresh, { id: 'x', name: 'NAS' }),
  ]);
  assert.equal(fresh.fake.discoveredDevices.length, 2);
});

test('every feature carries the columns Gladys needs to create it', () => {
  for (const feature of buildDevice(gladys, JD).features) {
    const where = feature.name ?? feature.external_id;
    assert.ok(typeof feature.name === 'string' && feature.name.length > 0, `${where}: name`);
    assert.ok(Number.isFinite(feature.min), `${where}: min`);
    assert.ok(Number.isFinite(feature.max), `${where}: max`);
    assert.ok(feature.min <= feature.max, `${where}: min must not exceed max`);
    assert.equal(typeof feature.read_only, 'boolean', `${where}: read_only`);
    assert.equal(typeof feature.has_feedback, 'boolean', `${where}: has_feedback`);
  }
});

test('the external ids are built from the My.JDownloader device id, never the name', () => {
  const device = buildDevice(gladys, JD);
  assert.equal(device.external_id, gladys.externalIds('jdownloader', JD.id).device);
  const renamed = buildDevice(gladys, { ...JD, name: 'Renamed' });
  assert.deepEqual(
    renamed.features.map((f) => f.external_id),
    device.features.map((f) => f.external_id),
  );
  assert.equal(renamed.name, 'JDownloader Renamed');
});

test('only the pause and speed limit switches are controllable', () => {
  const writable = buildDevice(gladys, JD)
    .features.filter((f) => !f.read_only)
    .map((f) => featureKey(f.external_id));
  assert.deepEqual(writable, [FEATURE.PAUSED, FEATURE.SPEED_LIMIT]);
});

test('the device is polled every minute', () => {
  const device = buildDevice(gladys, JD);
  assert.equal(device.should_poll, true);
  assert.equal(device.poll_frequency, DEVICE_POLL_FREQUENCIES.EVERY_MINUTES);
});

test('jdIdFromExternalId reads the device id back from a device or feature id', () => {
  const ids = gladys.externalIds('jdownloader', JD.id);
  assert.equal(jdIdFromExternalId(gladys, ids.device), JD.id);
  assert.equal(jdIdFromExternalId(gladys, ids.feature(FEATURE.PAUSED)), JD.id);
  assert.equal(jdIdFromExternalId(gladys, 'ext:other:plug:1'), null);
  assert.equal(jdIdFromExternalId(gladys, undefined), null);
});

test('buildStates covers every feature, converting the units', () => {
  const states = buildStates(gladys, JD.id, {
    status: 'running',
    speedBps: 1.5 * 1024 * 1024,
    bytesRemaining: 3 * 1024 ** 3,
    packageCount: 2,
    linkCount: 5,
    linkgrabberCount: 1,
    paused: false,
    speedLimit: true,
  });
  const ids = buildDevice(gladys, JD).features.map((f) => f.external_id);
  assert.deepEqual(
    states.map((s) => s.device_feature_external_id),
    ids,
  );
  const byKey = Object.fromEntries(
    states.map((s) => [featureKey(s.device_feature_external_id), s]),
  );
  assert.equal(byKey[FEATURE.STATUS].text, 'running');
  assert.equal(byKey[FEATURE.DOWNLOAD_SPEED].state, 1.5);
  assert.equal(byKey[FEATURE.REMAINING].state, 3);
  assert.equal(byKey[FEATURE.SPEED_LIMIT].state, 1);
});

test('the poller reads a device at the refresh interval of the config', async (t) => {
  t.mock.timers.enable({ apis: ['Date'] });
  const pollDevice = createPoller();
  const reads = [];
  const service = { poll: async (jdId) => reads.push(jdId) };
  const device = { external_id: gladys.externalIds('jdownloader', JD.id).device };
  const everyFiveMinutes = normalizeConfig({ poll_frequency: 300 });

  assert.equal(await pollDevice(gladys, service, device, everyFiveMinutes), true);
  for (let minute = 1; minute < 5; minute += 1) {
    t.mock.timers.tick(DEVICE_POLL_FREQUENCIES.EVERY_MINUTES);
    assert.equal(await pollDevice(gladys, service, device, everyFiveMinutes), false);
  }
  // Gladys' tick may land a little early: the read is still due.
  t.mock.timers.tick(DEVICE_POLL_FREQUENCIES.EVERY_MINUTES - 50);
  assert.equal(await pollDevice(gladys, service, device, everyFiveMinutes), true);
  assert.deepEqual(reads, [JD.id, JD.id]);
});

test('the poller retries a failed read at the next poll', async () => {
  const pollDevice = createPoller();
  let fail = true;
  const service = {
    poll: async () => {
      if (fail) throw new Error('network down');
    },
  };
  const device = { external_id: gladys.externalIds('jdownloader', JD.id).device };
  const config = normalizeConfig();
  await assert.rejects(pollDevice(gladys, service, device, config), /network down/);
  fail = false;
  assert.equal(await pollDevice(gladys, service, device, config), true);
});

test('the poller ignores a device that is not a JDownloader', async () => {
  const pollDevice = createPoller();
  const service = { poll: async () => assert.fail('must not poll') };
  assert.equal(
    await pollDevice(gladys, service, { external_id: 'nope' }, normalizeConfig()),
    false,
  );
});
