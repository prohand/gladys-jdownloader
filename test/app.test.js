import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers/setup.js';
import { createFakeMyJDownloader, createInstance, pkg } from './helpers/fakeMyJDownloader.js';
import { TRIGGERS } from '../src/service.js';
import { FEATURE } from '../src/devices/jdownloader.js';

const MB = 1024 * 1024;

test('on connection, the instances online are published and the status is connected', async () => {
  const server = createFakeMyJDownloader({
    instances: [
      createInstance({ id: 'a1', name: 'Home' }),
      createInstance({ id: 'b2', name: 'NAS' }),
    ],
  });
  const { gladys } = await setup({ server });
  assert.deepEqual(
    gladys.fake.discoveredDevices.map((d) => d.name),
    ['JDownloader Home', 'JDownloader NAS'],
  );
  assert.equal(gladys.fake.connectionStatus.connected, true);
});

test('without credentials, nothing is published and the status asks for them', async () => {
  const { gladys } = await setup({ config: {} });
  assert.deepEqual(gladys.fake.discoveredDevices, []);
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.match(gladys.fake.connectionStatus.message.fr, /e-mail et le mot de passe/);
});

test('a wrong password reports the refused credentials', async () => {
  const { gladys } = await setup({ config: { email: 'user@example.com', password: 'nope' } });
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.match(gladys.fake.connectionStatus.message.en, /refused the email or password/);
});

test('the scan request lists the instances again', async () => {
  const { gladys, server } = await setup();
  server.instances.push(createInstance({ id: 'new', name: 'Office' }));
  await gladys.fake.scanRequest();
  assert.equal(gladys.fake.discoveredDevices.length, 2);
});

test('a poll publishes the states of the instance', async () => {
  const server = createFakeMyJDownloader({
    instances: [
      createInstance({
        state: 'RUNNING',
        speed: 5 * MB,
        packages: [
          pkg('p1', { bytesLoaded: 50 * MB, running: true, childCount: 3 }),
          pkg('p2', { finished: true, bytesLoaded: 100 * MB }),
          pkg('p3', { enabled: false }),
        ],
        linkgrabber: [{ uuid: 1 }, { uuid: 2 }],
        toolbar: { pause: false, limit: true },
      }),
    ],
  });
  const { gladys, ids } = await setup({ server });
  const [device] = gladys.fake.discoveredDevices;
  assert.deepEqual(await gladys.fake.poll(device), { success: true });

  const feature = (key) => gladys.fake.lastState(ids().feature(key));
  assert.equal(feature(FEATURE.STATUS), 'running');
  assert.equal(feature(FEATURE.DOWNLOAD_SPEED), 5);
  // Only the enabled, unfinished packages count: 50 MB left of p1.
  assert.equal(feature(FEATURE.REMAINING), 0.05);
  assert.equal(feature(FEATURE.PACKAGES), 3);
  assert.equal(feature(FEATURE.LINKS), 7);
  assert.equal(feature(FEATURE.LINKGRABBER), 2);
  assert.equal(feature(FEATURE.PAUSED), 0);
  assert.equal(feature(FEATURE.SPEED_LIMIT), 1);
});

test('the poller reads at the interval of the configuration, not at every poll', async () => {
  const { gladys, server } = await setup({
    config: { email: 'user@example.com', password: 'secret-password', poll_frequency: 600 },
  });
  const [device] = gladys.fake.discoveredDevices;
  await gladys.fake.poll(device);
  await gladys.fake.poll(device);
  const reads = server.requests.filter((r) => r.path === '/downloadcontroller/getCurrentState');
  assert.equal(reads.length, 1);
});

test('a finished package fires package_finished, the empty queue all_downloads_finished', async () => {
  const { gladys, server, ids, poll } = await setup();
  const jd = server.instance('jd-home');
  jd.packages = [pkg('p1', { running: true }), pkg('p2')];
  await poll(); // baseline: nothing fired
  assert.deepEqual(gladys.fake.sceneEvents, []);

  jd.packages[0] = pkg('p1', { finished: true, bytesLoaded: 100 * MB, name: 'Holidays' });
  await poll();
  assert.deepEqual(gladys.fake.sceneEvents, [
    {
      key: TRIGGERS.PACKAGE_FINISHED,
      data: {
        device: ids().device,
        jdownloader_name: 'Home',
        package_name: 'Holidays',
        size_mb: 100,
        save_to: '/downloads',
      },
    },
  ]);

  jd.packages[1] = pkg('p2', { finished: true });
  await poll();
  const keys = gladys.fake.sceneEvents.map((e) => e.key);
  assert.deepEqual(keys, [
    TRIGGERS.PACKAGE_FINISHED,
    TRIGGERS.PACKAGE_FINISHED,
    TRIGGERS.ALL_DOWNLOADS_FINISHED,
  ]);
  assert.equal(gladys.fake.sceneEvents[2].data.package_count, 2);

  // Nothing new: no event.
  await poll();
  assert.equal(gladys.fake.sceneEvents.length, 3);
});

test('a package added and finished between two polls still fires package_finished', async () => {
  const { gladys, server, poll } = await setup();
  await poll();
  server.instance('jd-home').packages = [pkg('fast', { finished: true })];
  await poll();
  assert.deepEqual(
    gladys.fake.sceneEvents.map((e) => e.key),
    [TRIGGERS.PACKAGE_FINISHED],
  );
});

test('packages already finished at start-up fire nothing', async () => {
  const server = createFakeMyJDownloader({
    instances: [createInstance({ packages: [pkg('old', { finished: true })] })],
  });
  const { gladys, poll } = await setup({ server });
  await poll();
  await poll();
  assert.deepEqual(gladys.fake.sceneEvents, []);
});

test('offline and back online fire their events once, and the status says offline', async () => {
  const { gladys, server, ids, poll } = await setup();
  await poll();
  server.instance('jd-home').online = false;
  assert.equal(await poll(), null);
  await poll();
  assert.equal(gladys.fake.lastState(ids().feature(FEATURE.STATUS)), 'offline');
  server.instance('jd-home').online = true;
  await poll();
  assert.deepEqual(
    gladys.fake.sceneEvents.map((e) => e.key),
    [TRIGGERS.JDOWNLOADER_OFFLINE, TRIGGERS.JDOWNLOADER_ONLINE],
  );
  assert.equal(gladys.fake.lastState(ids().feature(FEATURE.STATUS)), 'idle');
});

test('an update becoming available fires update_available', async () => {
  const { gladys, server, poll } = await setup();
  await poll();
  server.instance('jd-home').updateAvailable = true;
  await poll();
  await poll();
  assert.deepEqual(
    gladys.fake.sceneEvents.map((e) => e.key),
    [TRIGGERS.UPDATE_AVAILABLE],
  );
});

test('My.JDownloader unreachable during a poll fails it and reports the connection once', async () => {
  const { gladys, server, poll } = await setup();
  const [device] = gladys.fake.discoveredDevices;
  server.reachable = false;
  const ack = await gladys.fake.poll(device);
  assert.equal(ack.success, false);
  assert.equal(gladys.fake.connectionStatus.connected, false);
  const before = gladys.fake.connectionStatuses.length;
  await assert.rejects(poll());
  assert.equal(gladys.fake.connectionStatuses.length, before, 'one status per outage');
  server.reachable = true;
  await poll();
  assert.equal(gladys.fake.connectionStatus.connected, true);
  assert.equal(gladys.fake.connectionStatuses.length, before + 1);
});

test('the pause switch pauses and resumes the downloads', async () => {
  const { gladys, server, ids } = await setup();
  const device = gladys.fake.discoveredDevices[0];
  const paused = device.features.find((f) => f.external_id === ids().feature(FEATURE.PAUSED));
  assert.deepEqual(await gladys.fake.setValue(device, paused, 1), { success: true });
  assert.equal(server.instance('jd-home').toolbar.pause, true);
  assert.equal(gladys.fake.lastState(paused.external_id), 1);
  await gladys.fake.setValue(device, paused, 0);
  assert.equal(server.instance('jd-home').toolbar.pause, false);
});

test('the speed limit switch toggles only when needed', async () => {
  const { gladys, server, ids } = await setup();
  const device = gladys.fake.discoveredDevices[0];
  const limit = device.features.find((f) => f.external_id === ids().feature(FEATURE.SPEED_LIMIT));
  await gladys.fake.setValue(device, limit, 1);
  await gladys.fake.setValue(device, limit, 1);
  assert.equal(server.instance('jd-home').toolbar.limit, true);
  const toggles = server.requests.filter((r) => r.path === '/toolbar/toggleDownloadSpeedLimit');
  assert.equal(toggles.length, 1);
});

test('a read-only feature refuses a command', async () => {
  const { gladys, ids } = await setup();
  const device = gladys.fake.discoveredDevices[0];
  const speed = device.features.find(
    (f) => f.external_id === ids().feature(FEATURE.DOWNLOAD_SPEED),
  );
  const ack = await gladys.fake.setValue(device, speed, 1);
  assert.equal(ack.success, false);
});

test('the test_connection action names the instances online', async () => {
  const { gladys } = await setup();
  const ack = await gladys.fake.action('test_connection', {});
  assert.equal(ack.success, true);
  assert.match(ack.data.message.fr, /1 JDownloader en ligne \(Home\)/);
  assert.ok(ack.data.message.de && ack.data.message.es);
});

test('the test_connection action fails with the reason', async () => {
  const { gladys } = await setup({ config: { email: 'user@example.com', password: 'bad' } });
  const ack = await gladys.fake.action('test_connection', {});
  assert.equal(ack.success, false);
  assert.match(ack.error, /refused the email or password/);
});

test('new credentials open a new session and publish the instances', async () => {
  const { gladys } = await setup({ config: {} });
  await gladys.fake.configUpdated({ email: 'user@example.com', password: 'secret-password' });
  assert.equal(gladys.fake.discoveredDevices.length, 1);
  assert.equal(gladys.fake.connectionStatus.connected, true);
});

test('shutting down closes the My.JDownloader session', async () => {
  const { app, server, poll } = await setup();
  await poll();
  await app.stop();
  assert.equal(server.sessions.size, 0);
});

test('after refused credentials, polls stop logging in until the user acts', async () => {
  const { gladys, server, app } = await setup({
    config: { email: 'user@example.com', password: 'bad' },
  });
  const logins = () => server.requests.filter((r) => r.path === '/my/connect').length;
  const before = logins();
  await assert.rejects(app.service.poll('jd-home'), /refused the email or password/);
  assert.equal(logins(), before, 'no login attempt from a poll');
  // The user fixes the password: the next attempt goes through.
  await gladys.fake.configUpdated({ email: 'user@example.com', password: 'secret-password' });
  assert.equal(gladys.fake.connectionStatus.connected, true);
  assert.ok(await app.service.poll('jd-home'));
});
