// -----------------------------------------------------------------------------
// JDownloader device API, on top of the My.JDownloader client.
//
// The paths and query objects are those of the JDownloader remote API (the
// ones the Home Assistant integration uses through myjdapi): download
// controller, downloads list (downloadsV2), link grabber (linkgrabberv2),
// toolbar (pause, speed limit) and updater.
// -----------------------------------------------------------------------------

// Download controller states, as JDownloader names them, and how the
// integration names them (the `status` text feature, the widget, scenes).
export const JD_STATES = {
  RUNNING: 'running',
  PAUSE: 'paused',
  STOPPED: 'stopped',
  STOPPING: 'stopped',
  IDLE: 'idle',
};
export const STATUS = {
  RUNNING: 'running',
  PAUSED: 'paused',
  STOPPED: 'stopped',
  IDLE: 'idle',
  OFFLINE: 'offline',
};

const PACKAGE_QUERY = {
  bytesLoaded: true,
  bytesTotal: true,
  childCount: true,
  enabled: true,
  eta: true,
  finished: true,
  running: true,
  saveTo: true,
  speed: true,
  status: true,
  maxResults: -1,
  startAt: 0,
};
const LINKGRABBER_QUERY = { maxResults: -1, startAt: 0 };

export function normalizeState(raw) {
  return JD_STATES[String(raw ?? '').toUpperCase()] ?? STATUS.IDLE;
}

function toPackage(raw) {
  const bytesTotal = Math.max(0, Number(raw.bytesTotal) || 0);
  const bytesLoaded = Math.min(bytesTotal, Math.max(0, Number(raw.bytesLoaded) || 0));
  return {
    uuid: String(raw.uuid),
    name: String(raw.name ?? ''),
    bytesTotal,
    bytesLoaded,
    links: Number(raw.childCount) || 0,
    enabled: raw.enabled !== false,
    finished: raw.finished === true,
    running: raw.running === true,
    speed: Number(raw.speed) || 0,
    eta: Number.isFinite(Number(raw.eta)) ? Number(raw.eta) : null,
    saveTo: raw.saveTo ? String(raw.saveTo) : '',
    status: raw.status ? String(raw.status) : '',
  };
}

/**
 * Read everything the integration shows of one JDownloader. Throws a
 * MyJDownloaderError of type OFFLINE when the instance is not connected to
 * My.JDownloader.
 */
export async function readSnapshot(client, deviceId) {
  const state = await client.callDevice(deviceId, '/downloadcontroller/getCurrentState');
  const speed = await client.callDevice(deviceId, '/downloadcontroller/getSpeedInBps');
  const packages = (
    (await client.callDevice(deviceId, '/downloadsV2/queryPackages', [PACKAGE_QUERY])) ?? []
  ).map(toPackage);
  const grabbed =
    (await client.callDevice(deviceId, '/linkgrabberv2/queryLinks', [LINKGRABBER_QUERY])) ?? [];
  const toolbar = (await client.callDevice(deviceId, '/toolbar/getStatus')) ?? {};
  const updateAvailable = await client.callDevice(deviceId, '/update/isUpdateAvailable');

  const status = normalizeState(state);
  const pending = packages.filter((p) => p.enabled && !p.finished);
  return {
    status,
    speedBps: Math.max(0, Number(speed) || 0),
    packages,
    packageCount: packages.length,
    linkCount: packages.reduce((sum, p) => sum + p.links, 0),
    pendingCount: pending.length,
    bytesRemaining: pending.reduce((sum, p) => sum + (p.bytesTotal - p.bytesLoaded), 0),
    linkgrabberCount: grabbed.length,
    paused: toolbar.pause === true || status === STATUS.PAUSED,
    speedLimit: toolbar.limit === true,
    updateAvailable: updateAvailable === true,
  };
}

/** Current download controller state, normalized (e.g. 'running'). */
export async function readStatus(client, deviceId) {
  return normalizeState(await client.callDevice(deviceId, '/downloadcontroller/getCurrentState'));
}

export const COMMANDS = ['start', 'stop', 'pause', 'resume'];

/** Start, stop, pause or resume the downloads. */
export async function runCommand(client, deviceId, command) {
  switch (command) {
    case 'start':
      return client.callDevice(deviceId, '/downloadcontroller/start');
    case 'stop':
      return client.callDevice(deviceId, '/downloadcontroller/stop');
    case 'pause':
      return client.callDevice(deviceId, '/downloadcontroller/pause', [true]);
    case 'resume':
      return client.callDevice(deviceId, '/downloadcontroller/pause', [false]);
    default:
      throw new Error(`Unknown command: ${command}`);
  }
}

/** Enable or disable the download speed limit set in JDownloader. */
export async function setSpeedLimit(client, deviceId, enabled) {
  const toolbar = (await client.callDevice(deviceId, '/toolbar/getStatus')) ?? {};
  // The API only toggles: toggle when the current state differs.
  if ((toolbar.limit === true) !== enabled) {
    await client.callDevice(deviceId, '/toolbar/toggleDownloadSpeedLimit');
  }
}

/** Split a free text into links (spaces, commas, semicolons or new lines). */
export function parseLinks(text) {
  return String(text ?? '')
    .split(/[\s,;]+/)
    .map((link) => link.trim())
    .filter((link) => /^[a-z][a-z0-9+.-]*:\/\/\S+$/i.test(link));
}

/** Send links to the link grabber. Resolves the number of links sent. */
export async function addLinks(
  client,
  deviceId,
  { links, packageName, destinationFolder, autostart },
) {
  const list = parseLinks(links);
  if (list.length === 0) {
    throw new Error('No valid link (http://, https://, ftp://...) in the text');
  }
  const query = { autostart: autostart !== false, links: list.join('\n') };
  if (packageName) query.packageName = packageName;
  if (destinationFolder) query.destinationFolder = destinationFolder;
  await client.callDevice(deviceId, '/linkgrabberv2/addLinks', [query]);
  return list.length;
}

/** Look for a JDownloader update; install it (restart) when asked to. */
export async function checkForUpdate(client, deviceId, { install = false } = {}) {
  await client.callDevice(deviceId, '/update/runUpdateCheck');
  const available = (await client.callDevice(deviceId, '/update/isUpdateAvailable')) === true;
  if (available && install) {
    await client.callDevice(deviceId, '/update/restartAndUpdate');
  }
  return { available, restarted: available && install };
}
