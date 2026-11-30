// -----------------------------------------------------------------------------
// My.JDownloader cloud API client.
//
// JDownloader has no supported local API: the official remote access goes
// through the My.JDownloader relay (api.jdownloader.org), which is what the
// Home Assistant integration (myjdapi) uses too. The protocol:
//
//   - two secrets derived from the account: sha256(email + password + "server")
//     signs and decrypts the account calls, sha256(email + password + "device")
//     is the root of the device calls. The password itself never leaves the
//     container;
//   - account calls are GET requests signed with HMAC-SHA256, their answer is
//     AES-128-CBC encrypted (IV = first half of the 32-byte token, key = second
//     half);
//   - once connected, the session token rotates both tokens:
//     serverToken = sha256(previousServerToken + session) and
//     deviceToken = sha256(deviceSecret + session);
//   - device calls are POST requests to /t_<session>_<deviceId>/<path>, whose
//     body (`{ apiVer, url, params, rid }`) and answer are encrypted with the
//     device token;
//   - every request carries a request id (`rid`) the answer must echo.
//
// No dependency: Node's crypto and fetch cover it. `fetch` is injectable so
// the tests run against an in-memory server, without network.
// -----------------------------------------------------------------------------

import { createCipheriv, createDecipheriv, createHash, createHmac } from 'node:crypto';

export const API_URL = 'https://api.jdownloader.org';
// Identifies this client to My.JDownloader (free-form, shown in its logs).
export const APP_KEY = 'gladys-jdownloader';
const API_VERSION = 1;
const DEFAULT_TIMEOUT_MS = 15_000;

// Error types the My.JDownloader server answers (`{ src, type }`).
export const ERROR_TYPES = {
  AUTH_FAILED: 'AUTH_FAILED',
  TOKEN_INVALID: 'TOKEN_INVALID',
  OFFLINE: 'OFFLINE',
  EMAIL_NOT_CONFIRMED: 'ERROR_EMAIL_NOT_CONFIRMED',
  TOO_MANY_REQUESTS: 'TOO_MANY_REQUESTS',
};

export class MyJDownloaderError extends Error {
  constructor(type, message, status) {
    super(message ?? type);
    this.name = 'MyJDownloaderError';
    this.type = type;
    this.status = status;
  }
}

/** sha256(email.toLowerCase() + password + domain) as a Buffer. */
export function createSecret(email, password, domain) {
  return createHash('sha256')
    .update(`${email.toLowerCase()}${password}${domain.toLowerCase()}`, 'utf8')
    .digest();
}

/** sha256(token + bytes of the hex session token), the token rotation. */
export function rotateToken(token, sessionToken) {
  return createHash('sha256')
    .update(Buffer.concat([token, Buffer.from(sessionToken, 'hex')]))
    .digest();
}

export function sign(token, data) {
  return createHmac('sha256', token).update(data, 'utf8').digest('hex');
}

export function encrypt(token, plaintext) {
  const cipher = createCipheriv('aes-128-cbc', token.subarray(16, 32), token.subarray(0, 16));
  return Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]).toString('base64');
}

export function decrypt(token, base64) {
  const decipher = createDecipheriv('aes-128-cbc', token.subarray(16, 32), token.subarray(0, 16));
  return Buffer.concat([decipher.update(Buffer.from(base64, 'base64')), decipher.final()]).toString(
    'utf8',
  );
}

// Python's urllib quote(), as the reference client: '/' stays as is, and the
// characters encodeURIComponent leaves alone (!'()*) are escaped.
export function quote(value) {
  return encodeURIComponent(String(value))
    .replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
    .replace(/%2F/g, '/');
}

export class MyJDownloaderClient {
  /**
   * @param {object} options
   * @param {string} options.email
   * @param {string} options.password
   * @param {typeof fetch} [options.fetch]
   * @param {string} [options.apiUrl]
   * @param {number} [options.timeoutMs]
   */
  constructor({ email, password, fetch: fetchImpl = globalThis.fetch, apiUrl, timeoutMs } = {}) {
    if (!email || !password) {
      throw new MyJDownloaderError(ERROR_TYPES.AUTH_FAILED, 'Missing email or password');
    }
    this.email = email;
    this.fetch = fetchImpl;
    this.apiUrl = apiUrl ?? API_URL;
    this.timeoutMs = timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.loginSecret = createSecret(email, password, 'server');
    this.deviceSecret = createSecret(email, password, 'device');
    this.sessionToken = null;
    this.regainToken = null;
    this.serverToken = null;
    this.deviceToken = null;
    this.lastRid = 0;
    // Requests run one after the other: the server expects increasing
    // request ids, and a session rotation must not race a running call.
    this.queue = Promise.resolve();
  }

  get connected() {
    return this.sessionToken !== null;
  }

  nextRid() {
    this.lastRid = Math.max(Date.now(), this.lastRid + 1);
    return this.lastRid;
  }

  enqueue(task) {
    const run = this.queue.then(task, task);
    this.queue = run.catch(() => {});
    return run;
  }

  /** Log in to the account (new session). */
  connect() {
    return this.enqueue(() => this.connectNow());
  }

  async connectNow() {
    this.sessionToken = null;
    this.serverToken = null;
    const response = await this.accountRequest('/my/connect', [
      ['email', this.email],
      ['appkey', APP_KEY],
    ]);
    this.applySession(response);
  }

  applySession(response, rotateServer = false) {
    const previous = rotateServer && this.serverToken ? this.serverToken : this.loginSecret;
    this.sessionToken = response.sessiontoken;
    this.regainToken = response.regaintoken;
    this.serverToken = rotateToken(previous, this.sessionToken);
    this.deviceToken = rotateToken(this.deviceSecret, this.sessionToken);
  }

  /** Renew an expired session with the regain token, or log in again. */
  async reconnectNow() {
    if (this.regainToken) {
      try {
        const response = await this.accountRequest('/my/reconnect', [
          ['sessiontoken', this.sessionToken],
          ['regaintoken', this.regainToken],
        ]);
        this.applySession(response, true);
        return;
      } catch (err) {
        if (!isSessionError(err)) throw err;
      }
    }
    await this.connectNow();
  }

  /** JDownloader instances linked to the account: `[{ id, name, type }]`. */
  listDevices() {
    return this.enqueue(() =>
      this.withSession(async () => {
        const response = await this.accountRequest('/my/listdevices', [
          ['sessiontoken', this.sessionToken],
        ]);
        return response.list ?? [];
      }),
    );
  }

  /**
   * Call the API of one JDownloader (e.g. '/downloadcontroller/getCurrentState').
   * Resolves the `data` of its answer.
   */
  callDevice(deviceId, path, params = []) {
    return this.enqueue(() => this.withSession(() => this.deviceRequest(deviceId, path, params)));
  }

  /** Close the session (best effort). */
  disconnect() {
    return this.enqueue(async () => {
      if (!this.connected) return;
      try {
        await this.accountRequest('/my/disconnect', [['sessiontoken', this.sessionToken]]);
      } finally {
        this.sessionToken = null;
        this.regainToken = null;
        this.serverToken = null;
        this.deviceToken = null;
      }
    });
  }

  // Connect when needed, and retry once on an expired session.
  async withSession(task) {
    if (!this.connected) {
      await this.connectNow();
    }
    try {
      return await task();
    } catch (err) {
      if (!isSessionError(err)) throw err;
      await this.reconnectNow();
      return task();
    }
  }

  async accountRequest(path, params) {
    const rid = this.nextRid();
    const query = [...params.map(([key, value]) => `${key}=${quote(value)}`), `rid=${rid}`].join(
      '&',
    );
    const token = this.serverToken ?? this.loginSecret;
    const signed = `${path}?${query}`;
    const url = `${this.apiUrl}${signed}&signature=${sign(token, signed)}`;
    const response = await this.send(url, { method: 'GET' });
    const body = await this.readBody(response, token);
    checkRid(body, rid);
    return body;
  }

  async deviceRequest(deviceId, path, params) {
    const rid = this.nextRid();
    const payload = JSON.stringify({
      apiVer: API_VERSION,
      url: path,
      // The reference client sends every parameter as a string: objects and
      // booleans JSON-encoded, strings as they are.
      params: params.map((p) => (typeof p === 'string' ? p : JSON.stringify(p))),
      rid,
    });
    const url = `${this.apiUrl}/t_${quote(this.sessionToken)}_${quote(deviceId)}${path}`;
    const response = await this.send(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/aesjson-jd; charset=utf-8' },
      body: encrypt(this.deviceToken, payload),
    });
    const body = await this.readBody(response, this.deviceToken);
    checkRid(body, rid);
    return body.data;
  }

  async send(url, init) {
    try {
      return await this.fetch(url, { ...init, signal: AbortSignal.timeout(this.timeoutMs) });
    } catch (err) {
      // Never echo the URL: it carries the session token.
      throw new MyJDownloaderError('NETWORK', `My.JDownloader unreachable (${err.name})`);
    }
  }

  async readBody(response, token) {
    const text = await response.text();
    if (response.ok) {
      return JSON.parse(decryptOrPlain(token, text));
    }
    // Errors come as plain JSON, or encrypted with the request token.
    let error;
    try {
      error = JSON.parse(decryptOrPlain(token, text));
    } catch {
      error = {};
    }
    const type = error.type ?? `HTTP_${response.status}`;
    throw new MyJDownloaderError(type, `My.JDownloader error: ${type}`, response.status);
  }
}

function decryptOrPlain(token, text) {
  const trimmed = text.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    return trimmed;
  }
  return decrypt(token, trimmed);
}

function checkRid(body, rid) {
  // An answer to another request (a replay) is refused, like the reference
  // client does.
  if (body && body.rid !== undefined && body.rid !== rid) {
    throw new MyJDownloaderError('BAD_RID', 'My.JDownloader answered another request');
  }
}

export function isSessionError(err) {
  return err instanceof MyJDownloaderError && err.type === ERROR_TYPES.TOKEN_INVALID;
}

export function isOfflineError(err) {
  return err instanceof MyJDownloaderError && err.type === ERROR_TYPES.OFFLINE;
}

export function isAuthError(err) {
  return (
    err instanceof MyJDownloaderError &&
    (err.type === ERROR_TYPES.AUTH_FAILED || err.type === ERROR_TYPES.EMAIL_NOT_CONFIRMED)
  );
}
