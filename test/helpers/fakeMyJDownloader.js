// -----------------------------------------------------------------------------
// In-memory My.JDownloader server, for the tests (no network).
//
// It plays the server side of the protocol (signed GET account calls, AES
// encrypted answers, encrypted POST device calls, session rotation, request
// ids) and simulates the JDownloader instances behind it. Hand its `fetch` to
// the MyJDownloaderClient.
// -----------------------------------------------------------------------------

import {
  createSecret,
  decrypt,
  encrypt,
  MyJDownloaderClient,
  rotateToken,
  sign,
} from '../../src/myjdownloader.js';

export const EMAIL = 'user@example.com';
export const PASSWORD = 'secret-password';

let counter = 0;
const token = () => (++counter).toString(16).padStart(64, 'a');

/** A simulated JDownloader instance. */
export function createInstance({ id = 'jd-home', name = 'Home', ...state } = {}) {
  return {
    id,
    name,
    online: true,
    state: 'IDLE',
    speed: 0,
    packages: [],
    linkgrabber: [],
    toolbar: { pause: false, limit: false },
    updateAvailable: false,
    updateChecks: 0,
    restarts: 0,
    added: [],
    ...state,
  };
}

function handleDevice(jd, path, params) {
  switch (path) {
    case '/downloadcontroller/getCurrentState':
      return jd.state;
    case '/downloadcontroller/getSpeedInBps':
      return jd.speed;
    case '/downloadcontroller/start':
      jd.state = 'RUNNING';
      jd.toolbar.pause = false;
      return true;
    case '/downloadcontroller/stop':
      jd.state = 'STOPPED';
      return true;
    case '/downloadcontroller/pause': {
      const paused = JSON.parse(params[0]);
      jd.toolbar.pause = paused;
      jd.state = paused ? 'PAUSE' : 'RUNNING';
      return true;
    }
    case '/downloadsV2/queryPackages':
      JSON.parse(params[0]);
      return jd.packages;
    case '/linkgrabberv2/queryLinks':
      return jd.linkgrabber;
    case '/linkgrabberv2/addLinks':
      jd.added.push(JSON.parse(params[0]));
      return { id: jd.added.length };
    case '/toolbar/getStatus':
      return { ...jd.toolbar };
    case '/toolbar/toggleDownloadSpeedLimit':
      jd.toolbar.limit = !jd.toolbar.limit;
      return true;
    case '/update/isUpdateAvailable':
      return jd.updateAvailable;
    case '/update/runUpdateCheck':
      jd.updateChecks += 1;
      return null;
    case '/update/restartAndUpdate':
      jd.restarts += 1;
      return null;
    default:
      throw Object.assign(new Error('unknown path'), {
        status: 404,
        type: 'API_COMMAND_NOT_FOUND',
      });
  }
}

export function createFakeMyJDownloader({
  email = EMAIL,
  password = PASSWORD,
  instances = [createInstance()],
} = {}) {
  const loginSecret = createSecret(email, password, 'server');
  const deviceSecret = createSecret(email, password, 'device');
  const sessions = new Map(); // sessiontoken -> { serverToken, deviceToken, regaintoken }

  const server = {
    instances,
    sessions,
    requests: [],
    reachable: true,
    instance(id) {
      return instances.find((jd) => jd.id === id);
    },
    /** Invalidate every session, like an expiry on the server side. */
    expireSessions() {
      for (const session of sessions.values()) session.expired = true;
    },
    client(overrides = {}) {
      return new MyJDownloaderClient({ email, password, fetch: server.fetch, ...overrides });
    },
    async fetch(url, init = {}) {
      if (!server.reachable) {
        throw new TypeError('fetch failed');
      }
      const parsed = new URL(url);
      if (init.method === 'POST') {
        return handlePost(parsed, init);
      }
      return handleGet(parsed);
    },
  };

  const reply = (status, body) =>
    new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
  const error = (status, type) => reply(status, { src: 'MYJD', type });

  function openSession(previousServerToken) {
    const sessiontoken = token();
    const regaintoken = token();
    sessions.set(sessiontoken, {
      regaintoken,
      serverToken: rotateToken(previousServerToken, sessiontoken),
      deviceToken: rotateToken(deviceSecret, sessiontoken),
    });
    return { sessiontoken, regaintoken };
  }

  function handleGet(url) {
    const raw = `${url.pathname}${url.search}`;
    const [signed, signature] = raw.split('&signature=');
    const params = url.searchParams;
    const rid = Number(params.get('rid'));
    server.requests.push({ path: url.pathname });

    if (url.pathname === '/my/connect') {
      if (params.get('email') !== email || sign(loginSecret, signed) !== signature) {
        return error(403, 'AUTH_FAILED');
      }
      return reply(200, encrypt(loginSecret, JSON.stringify({ ...openSession(loginSecret), rid })));
    }

    const session = sessions.get(params.get('sessiontoken'));
    if (!session || sign(session.serverToken, signed) !== signature) {
      return error(403, 'TOKEN_INVALID');
    }
    if (url.pathname === '/my/reconnect') {
      if (session.regaintoken !== params.get('regaintoken')) {
        return error(403, 'TOKEN_INVALID');
      }
      sessions.delete(params.get('sessiontoken'));
      const opened = openSession(session.serverToken);
      return reply(200, encrypt(session.serverToken, JSON.stringify({ ...opened, rid })));
    }
    if (session.expired) {
      return error(403, 'TOKEN_INVALID');
    }
    if (url.pathname === '/my/listdevices') {
      const list = instances
        .filter((jd) => jd.online)
        .map((jd) => ({ id: jd.id, name: jd.name, type: 'jd' }));
      return reply(200, encrypt(session.serverToken, JSON.stringify({ list, rid })));
    }
    if (url.pathname === '/my/disconnect') {
      sessions.delete(params.get('sessiontoken'));
      return reply(200, encrypt(session.serverToken, JSON.stringify({ rid })));
    }
    return error(404, 'NOT_FOUND');
  }

  function handlePost(url, init) {
    const match = url.pathname.match(/^\/t_([0-9a-f]+)_([^/]+)(\/.+)$/);
    const session = match && sessions.get(match[1]);
    if (!session || session.expired) {
      return error(403, 'TOKEN_INVALID');
    }
    assertHeader(init);
    const request = JSON.parse(decrypt(session.deviceToken, init.body));
    const deviceId = decodeURIComponent(match[2]);
    server.requests.push({ path: match[3], deviceId, params: request.params });
    if (request.url !== match[3] || request.apiVer !== 1) {
      return error(400, 'BAD_PARAMETERS');
    }
    const jd = server.instance(deviceId);
    if (!jd || !jd.online) {
      // The real server answers this one encrypted.
      return reply(
        503,
        encrypt(session.deviceToken, JSON.stringify({ src: 'MYJD', type: 'OFFLINE' })),
      );
    }
    const data = handleDevice(jd, request.url, request.params);
    return reply(200, encrypt(session.deviceToken, JSON.stringify({ data, rid: request.rid })));
  }

  return server;
}

function assertHeader(init) {
  if (!String(init.headers?.['Content-Type']).startsWith('application/aesjson-jd')) {
    throw new Error('device calls must be sent as application/aesjson-jd');
  }
}

/** A download package as JDownloader lists it. */
export function pkg(uuid, overrides = {}) {
  return {
    uuid,
    name: `Package ${uuid}`,
    bytesTotal: 100 * 1024 * 1024,
    bytesLoaded: 0,
    childCount: 2,
    enabled: true,
    finished: false,
    running: false,
    saveTo: '/downloads',
    speed: 0,
    status: '',
    ...overrides,
  };
}
