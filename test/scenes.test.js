import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { SCENE_ACTIONS } from '../src/scenes.js';
import { TRIGGERS } from '../src/service.js';
import { setup } from './helpers/setup.js';
import { pkg } from './helpers/fakeMyJDownloader.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const declarationOf = (list, key) => manifest[list].find((entry) => entry.key === key);
const keysOf = (list) => (list ?? []).map((entry) => entry.key);

test('control_downloads starts, pauses, resumes and stops the downloads', async () => {
  const { gladys, server, ids } = await setup();
  const device = ids().device;
  const run = (command) => gladys.fake.sceneAction('control_downloads', { device, command });

  assert.deepEqual(await run('start'), { success: true, data: { outputs: { status: 'running' } } });
  assert.deepEqual(await run('pause'), { success: true, data: { outputs: { status: 'paused' } } });
  assert.equal(server.instance('jd-home').toolbar.pause, true);
  assert.deepEqual(await run('resume'), {
    success: true,
    data: { outputs: { status: 'running' } },
  });
  assert.deepEqual(await run('stop'), { success: true, data: { outputs: { status: 'stopped' } } });
});

test('control_downloads refuses an unknown command or a foreign device', async () => {
  const { gladys, ids } = await setup();
  const bad = await gladys.fake.sceneAction('control_downloads', {
    device: ids().device,
    command: 'explode',
  });
  assert.equal(bad.success, false);
  const foreign = await gladys.fake.sceneAction('control_downloads', {
    device: 'ext:other:plug:1',
    command: 'start',
  });
  assert.equal(foreign.success, false);
});

test('add_links sends the links found in the text to the link grabber', async () => {
  const { gladys, server, ids } = await setup();
  const ack = await gladys.fake.sceneAction('add_links', {
    device: ids().device,
    links: 'https://example.com/a.zip, https://example.com/b.zip\nnot-a-link',
    package_name: 'Holidays',
    destination_folder: '/downloads/holidays',
    autostart: false,
  });
  assert.deepEqual(ack, { success: true, data: { outputs: { link_count: 2 } } });
  assert.deepEqual(server.instance('jd-home').added, [
    {
      autostart: false,
      links: 'https://example.com/a.zip\nhttps://example.com/b.zip',
      packageName: 'Holidays',
      destinationFolder: '/downloads/holidays',
    },
  ]);
});

test('add_links fails when the text holds no link', async () => {
  const { gladys, ids } = await setup();
  const ack = await gladys.fake.sceneAction('add_links', { device: ids().device, links: 'hello' });
  assert.equal(ack.success, false);
  assert.match(ack.error, /No valid link/);
});

test('check_for_update reports an update, and installs it only when asked', async () => {
  const { gladys, server, ids } = await setup();
  const jd = server.instance('jd-home');
  const device = ids().device;
  assert.deepEqual(await gladys.fake.sceneAction('check_for_update', { device }), {
    success: true,
    data: { outputs: { update_available: false, restarted: false } },
  });
  jd.updateAvailable = true;
  assert.deepEqual(await gladys.fake.sceneAction('check_for_update', { device, install: false }), {
    success: true,
    data: { outputs: { update_available: true, restarted: false } },
  });
  assert.equal(jd.restarts, 0);
  assert.deepEqual(await gladys.fake.sceneAction('check_for_update', { device, install: true }), {
    success: true,
    data: { outputs: { update_available: true, restarted: true } },
  });
  assert.equal(jd.restarts, 1);
  assert.equal(jd.updateChecks, 3);
});

test('a scene action never fires a scene event (no loop through the integration)', async () => {
  const { gladys, server, ids, poll } = await setup();
  server.instance('jd-home').packages = [pkg('p1')];
  await poll();
  await gladys.fake.sceneAction('control_downloads', { device: ids().device, command: 'start' });
  await gladys.fake.sceneAction('add_links', { device: ids().device, links: 'https://a.b/c' });
  assert.deepEqual(gladys.fake.sceneEvents, []);
});

test('the outputs resolved are the ones declared in the manifest', async () => {
  const { gladys, ids } = await setup();
  const device = ids().device;
  const fields = {
    control_downloads: { device, command: 'start' },
    add_links: { device, links: 'https://a.b/c' },
    check_for_update: { device },
  };
  for (const key of Object.keys(SCENE_ACTIONS)) {
    const ack = await gladys.fake.sceneAction(key, fields[key]);
    assert.equal(ack.success, true, `${key}: ${ack.error}`);
    assert.deepEqual(
      Object.keys(ack.data.outputs).sort(),
      keysOf(declarationOf('scene_actions', key).outputs).sort(),
      `${key}: outputs`,
    );
  }
});

test('every event data key is declared as a filter or a variable of its trigger', async () => {
  // The core drops the undeclared keys: a key missing from the manifest
  // would be a variable the scene author never sees.
  const { gladys, server, poll } = await setup();
  const jd = server.instance('jd-home');
  jd.packages = [pkg('p1')];
  await poll();
  jd.packages = [pkg('p1', { finished: true })];
  jd.updateAvailable = true;
  await poll();
  jd.online = false;
  await poll();
  jd.online = true;
  await poll();
  const fired = new Set(gladys.fake.sceneEvents.map((e) => e.key));
  assert.deepEqual([...fired].sort(), Object.values(TRIGGERS).sort());
  for (const event of gladys.fake.sceneEvents) {
    const declaration = declarationOf('scene_triggers', event.key);
    const declared = [...keysOf(declaration.fields), ...keysOf(declaration.variables)];
    for (const key of Object.keys(event.data)) {
      assert.ok(declared.includes(key), `${event.key}: "${key}" is not declared`);
    }
  }
});
