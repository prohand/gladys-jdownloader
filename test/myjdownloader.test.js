import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import {
  MyJDownloaderClient,
  MyJDownloaderError,
  createSecret,
  decrypt,
  encrypt,
  isAuthError,
  isOfflineError,
  quote,
  rotateToken,
} from '../src/myjdownloader.js';
import {
  EMAIL,
  PASSWORD,
  createFakeMyJDownloader,
  createInstance,
} from './helpers/fakeMyJDownloader.js';

test('the secrets are sha256(lowercased email + password + domain)', () => {
  const expected = createHash('sha256').update('user@example.compwserver').digest();
  assert.deepEqual(createSecret('User@Example.com', 'pw', 'server'), expected);
});

test('the token rotation hashes the token with the bytes of the hex session', () => {
  const secret = Buffer.alloc(32, 1);
  const expected = createHash('sha256')
    .update(Buffer.concat([secret, Buffer.from('abcd', 'hex')]))
    .digest();
  assert.deepEqual(rotateToken(secret, 'abcd'), expected);
});

test('encrypt and decrypt round-trip with AES-128-CBC (IV first half, key second half)', () => {
  const secret = createSecret(EMAIL, PASSWORD, 'device');
  const cipher = encrypt(secret, '{"hello":"world"}');
  assert.match(cipher, /^[A-Za-z0-9+/=]+$/);
  assert.equal(decrypt(secret, cipher), '{"hello":"world"}');
  // Another token cannot read it.
  assert.throws(() => decrypt(createSecret(EMAIL, PASSWORD, 'server'), cipher));
});

test('quote escapes like the reference client', () => {
  assert.equal(quote('a@b.c'), 'a%40b.c');
  assert.equal(quote("x/y!'()*"), 'x/y%21%27%28%29%2A');
});

test('the client needs credentials', () => {
  assert.throws(() => new MyJDownloaderClient({ email: '', password: 'x' }), MyJDownloaderError);
});

test('connect signs the request, then lists the instances online', async () => {
  const server = createFakeMyJDownloader({
    instances: [
      createInstance({ id: 'a1', name: 'Home' }),
      createInstance({ id: 'b2', name: 'NAS' }),
    ],
  });
  server.instance('b2').online = false;
  const client = server.client();
  await client.connect();
  assert.equal(client.connected, true);
  assert.deepEqual(await client.listDevices(), [{ id: 'a1', name: 'Home', type: 'jd' }]);
});

test('the URL signature is an HMAC-SHA256 of the path and query', async () => {
  const urls = [];
  const server = createFakeMyJDownloader();
  const client = server.client({
    fetch: (url, init) => {
      urls.push(url);
      return server.fetch(url, init);
    },
  });
  await client.connect();
  const [signed, signature] = urls[0]
    .replace('https://api.jdownloader.org', '')
    .split('&signature=');
  assert.match(
    signed,
    /^\/my\/connect\?email=user%40example\.com&appkey=gladys-jdownloader&rid=\d+$/,
  );
  const expected = createHmac('sha256', createSecret(EMAIL, PASSWORD, 'server'))
    .update(signed)
    .digest('hex');
  assert.equal(signature, expected);
});

test('a wrong password is an authentication error', async () => {
  const server = createFakeMyJDownloader();
  const client = server.client({ password: 'wrong' });
  const err = await client.connect().catch((e) => e);
  assert.ok(isAuthError(err), `got ${err}`);
});

test('device calls are encrypted and resolve the data', async () => {
  const server = createFakeMyJDownloader();
  server.instance('jd-home').state = 'RUNNING';
  const client = server.client();
  assert.equal(
    await client.callDevice('jd-home', '/downloadcontroller/getCurrentState'),
    'RUNNING',
  );
  await client.callDevice('jd-home', '/downloadcontroller/pause', [true]);
  const call = server.requests.find((r) => r.path === '/downloadcontroller/pause');
  // Parameters travel as strings, like the reference client sends them.
  assert.deepEqual(call.params, ['true']);
});

test('requests carry increasing request ids', async () => {
  const server = createFakeMyJDownloader();
  const client = server.client();
  await Promise.all([
    client.callDevice('jd-home', '/downloadcontroller/getSpeedInBps'),
    client.callDevice('jd-home', '/downloadcontroller/getSpeedInBps'),
  ]);
  const first = client.lastRid;
  await client.callDevice('jd-home', '/downloadcontroller/getSpeedInBps');
  assert.ok(client.lastRid > first);
});

test('an offline instance is reported as OFFLINE', async () => {
  const server = createFakeMyJDownloader();
  server.instance('jd-home').online = false;
  const err = await server
    .client()
    .callDevice('jd-home', '/downloadcontroller/getCurrentState')
    .catch((e) => e);
  assert.ok(isOfflineError(err), `got ${err}`);
});

test('an expired session is renewed with the regain token, transparently', async () => {
  const server = createFakeMyJDownloader();
  const client = server.client();
  await client.connect();
  const firstSession = client.sessionToken;
  server.expireSessions();
  assert.equal(await client.callDevice('jd-home', '/downloadcontroller/getCurrentState'), 'IDLE');
  assert.notEqual(client.sessionToken, firstSession);
  assert.ok(server.requests.some((r) => r.path === '/my/reconnect'));
});

test('a network failure never leaks the URL (it carries the session token)', async () => {
  const server = createFakeMyJDownloader();
  const client = server.client();
  await client.connect();
  server.reachable = false;
  const err = await client
    .callDevice('jd-home', '/downloadcontroller/getCurrentState')
    .catch((e) => e);
  assert.equal(err.type, 'NETWORK');
  assert.ok(!err.message.includes(client.sessionToken));
});

test('an answer to another request id is refused', async () => {
  const server = createFakeMyJDownloader();
  const client = server.client({
    fetch: async (url, init) => {
      const response = await server.fetch(url, init);
      if (init.method !== 'POST') return response;
      // Replay: re-encrypt the answer with a stale rid.
      const body = JSON.parse(decrypt(client.deviceToken, await response.text()));
      return new Response(encrypt(client.deviceToken, JSON.stringify({ ...body, rid: 1 })));
    },
  });
  const err = await client
    .callDevice('jd-home', '/downloadcontroller/getCurrentState')
    .catch((e) => e);
  assert.equal(err.type, 'BAD_RID');
});

test('disconnect closes the session', async () => {
  const server = createFakeMyJDownloader();
  const client = server.client();
  await client.connect();
  await client.disconnect();
  assert.equal(client.connected, false);
  assert.equal(server.sessions.size, 0);
});
