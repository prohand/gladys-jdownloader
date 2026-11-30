// -----------------------------------------------------------------------------
// The JDownloader service: the My.JDownloader session, the instances of the
// account, the polling, and the scene events.
//
// index.js wires it to the SDK handlers; scenes.js and widgets.js call its
// methods. Everything it knows of the instances is kept in memory: it is all
// re-read from My.JDownloader after a restart.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { MyJDownloaderClient, isAuthError, isOfflineError } from './myjdownloader.js';
import {
  addLinks,
  checkForUpdate,
  readSnapshot,
  readStatus,
  runCommand,
  setSpeedLimit,
} from './jdownloader.js';
import {
  FEATURE,
  buildDevice,
  buildOfflineStates,
  buildStates,
  deviceIds,
  featureKey,
  jdIdFromExternalId,
} from './devices/jdownloader.js';
import { MESSAGES, connectedMessage } from './i18n.js';

const logger = createLogger({ name: 'jdownloader' });

// Scene trigger keys, as declared in the manifest `scene_triggers` field.
// Keys are forever: scenes store them.
export const TRIGGERS = {
  PACKAGE_FINISHED: 'package_finished',
  ALL_DOWNLOADS_FINISHED: 'all_downloads_finished',
  JDOWNLOADER_OFFLINE: 'jdownloader_offline',
  JDOWNLOADER_ONLINE: 'jdownloader_online',
  UPDATE_AVAILABLE: 'update_available',
};

const BYTES_PER_MB = 1024 * 1024;

export class JDownloaderService {
  /**
   * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
   * @param {object} [options]
   * @param {(config: object) => MyJDownloaderClient} [options.createClient]
   * @param {() => void} [options.onChange] called when the shown data changed
   */
  constructor(gladys, { createClient, onChange } = {}) {
    this.gladys = gladys;
    this.createClient =
      createClient ??
      ((config) => new MyJDownloaderClient({ email: config.email, password: config.password }));
    this.onChange = onChange ?? (() => {});
    this.config = null;
    this.client = null;
    this.connectionOk = null;
    // Set when My.JDownloader refused the credentials: polls stop logging in
    // (repeated failed logins get an account throttled) until the user acts.
    this.authFailed = false;
    // jdId -> { id, name } (the instances My.JDownloader lists online)
    this.instances = new Map();
    // jdId -> { snapshot, at } (last read, for the widget)
    this.snapshots = new Map();
    // jdId -> what the previous poll saw, to fire events on transitions only
    this.memory = new Map();
  }

  /** Apply a (new) configuration; a credential change opens a new session. */
  setConfig(config) {
    const credentialsChanged =
      !this.config ||
      this.config.email !== config.email ||
      this.config.password !== config.password;
    this.config = config;
    if (credentialsChanged) {
      this.client?.disconnect().catch(() => {});
      this.client = config.email && config.password ? this.createClient(config) : null;
      this.instances.clear();
      this.snapshots.clear();
      this.memory.clear();
    }
  }

  requireClient() {
    if (!this.client) {
      throw new Error(MESSAGES.missingCredentials.en);
    }
    return this.client;
  }

  // The client for an automatic read: refused after a credential failure.
  requirePollingClient() {
    if (this.authFailed) {
      throw new Error(MESSAGES.authFailed.en);
    }
    return this.requireClient();
  }

  /**
   * Connect, list the instances of the account and publish them as
   * discovered devices. Reports the outcome in the connection status and
   * resolves it (`{ ok, message }`); never throws.
   */
  async discover() {
    if (!this.client) {
      await this.gladys.setConnectionStatus(false, MESSAGES.missingCredentials);
      await this.gladys.publishDiscoveredDevices([]);
      return { ok: false, message: MESSAGES.missingCredentials };
    }
    // An explicit attempt (connection, new config, scan, test button).
    this.authFailed = false;
    try {
      const list = await this.client.listDevices();
      this.instances = new Map(list.map((jd) => [jd.id, { id: jd.id, name: jd.name }]));
      await this.gladys.publishDiscoveredDevices(list.map((jd) => buildDevice(this.gladys, jd)));
      this.connectionOk = true;
      await this.gladys.setConnectionStatus(true);
      logger.info(`${list.length} JDownloader instance(s) online`);
      const message =
        list.length === 0 ? MESSAGES.noInstance : connectedMessage(list.map((jd) => jd.name));
      return { ok: true, message };
    } catch (err) {
      this.authFailed = isAuthError(err);
      const message = this.authFailed ? MESSAGES.authFailed : MESSAGES.unreachable;
      logger.error(`My.JDownloader connection failed: ${err.message}`);
      this.connectionOk = false;
      await this.gladys.setConnectionStatus(false, message);
      return { ok: false, message };
    }
  }

  /** Display name of an instance (My.JDownloader name, else the Gladys one). */
  instanceName(jdId) {
    const known = this.instances.get(jdId)?.name;
    if (known) return known;
    const device = this.gladys.devices?.find(
      (d) => d.external_id === deviceIds(this.gladys, jdId).device,
    );
    return device?.name ?? jdId;
  }

  /** The JDownloader id behind a device external_id; throws on a foreign one. */
  resolveJdId(externalId) {
    const jdId = jdIdFromExternalId(this.gladys, externalId);
    if (!jdId) {
      throw new Error(`Not a JDownloader device: ${externalId}`);
    }
    return jdId;
  }

  /**
   * Read one instance, publish its states and fire the scene events of what
   * changed since the previous poll.
   */
  async poll(jdId) {
    const client = this.requirePollingClient();
    const previous = this.memory.get(jdId);
    let snapshot;
    try {
      snapshot = await readSnapshot(client, jdId);
    } catch (err) {
      if (!isOfflineError(err)) {
        this.authFailed = isAuthError(err);
        await this.reportConnection(
          false,
          this.authFailed ? MESSAGES.authFailed : MESSAGES.unreachable,
        );
        throw err;
      }
      this.snapshots.delete(jdId);
      if (previous?.online !== false) {
        logger.warn(`JDownloader ${this.instanceName(jdId)} is offline`);
        await this.gladys.publishChangedStates(buildOfflineStates(this.gladys, jdId));
        this.memory.set(jdId, { ...previous, online: false });
        if (previous) {
          await this.fire(TRIGGERS.JDOWNLOADER_OFFLINE, jdId, {});
        }
        this.onChange(jdId);
      }
      return null;
    }

    await this.reportConnection(true);
    this.snapshots.set(jdId, { snapshot, at: Date.now() });
    await this.gladys.publishChangedStates(buildStates(this.gladys, jdId, snapshot));

    const finished = new Set(snapshot.packages.filter((p) => p.finished).map((p) => p.uuid));
    this.memory.set(jdId, {
      online: true,
      finished,
      pendingCount: snapshot.pendingCount,
      updateAvailable: snapshot.updateAvailable,
    });

    // The first poll after a start is the baseline: nothing "happened" yet.
    if (previous) {
      if (previous.online === false) {
        await this.fire(TRIGGERS.JDOWNLOADER_ONLINE, jdId, {});
      }
      if (previous.finished) {
        for (const pkg of snapshot.packages) {
          if (pkg.finished && !previous.finished.has(pkg.uuid)) {
            await this.fire(TRIGGERS.PACKAGE_FINISHED, jdId, {
              package_name: pkg.name,
              size_mb: Math.round(pkg.bytesTotal / BYTES_PER_MB),
              save_to: pkg.saveTo,
            });
          }
        }
      }
      if (previous.pendingCount > 0 && snapshot.pendingCount === 0) {
        await this.fire(TRIGGERS.ALL_DOWNLOADS_FINISHED, jdId, {
          package_count: snapshot.packageCount,
        });
      }
      if (previous.updateAvailable === false && snapshot.updateAvailable) {
        await this.fire(TRIGGERS.UPDATE_AVAILABLE, jdId, {});
      }
    }
    this.onChange(jdId);
    return snapshot;
  }

  // The connection status only changes on a transition: one request per
  // outage, not one per poll.
  async reportConnection(ok, message) {
    if (this.connectionOk === ok) return;
    this.connectionOk = ok;
    await this.gladys.setConnectionStatus(ok, ok ? undefined : message).catch(() => {});
  }

  async fire(key, jdId, data) {
    const payload = {
      device: deviceIds(this.gladys, jdId).device,
      jdownloader_name: this.instanceName(jdId),
      ...data,
    };
    logger.info(`Scene event ${key} (${payload.jdownloader_name})`);
    try {
      await this.gladys.publishSceneEvent(key, payload);
    } catch (err) {
      // An event lost (rate limit...) must not fail the poll: the states are
      // already published.
      logger.error(`Scene event ${key} refused: ${err.message}`);
    }
  }

  /**
   * Last snapshot of an instance, read now when older than `maxAgeMs`.
   * Resolves null when the instance is offline.
   */
  async getSnapshot(jdId, maxAgeMs) {
    const cached = this.snapshots.get(jdId);
    if (cached && Date.now() - cached.at <= maxAgeMs) {
      return cached.snapshot;
    }
    try {
      const snapshot = await readSnapshot(this.requireClient(), jdId);
      this.snapshots.set(jdId, { snapshot, at: Date.now() });
      return snapshot;
    } catch (err) {
      if (isOfflineError(err)) return null;
      throw err;
    }
  }

  /** A command from Gladys on the `paused` or `speed-limit` switch. */
  async setValue(device, feature, value) {
    const jdId = this.resolveJdId(device.external_id);
    const client = this.requireClient();
    const on = Number(value) === 1;
    switch (featureKey(feature.external_id)) {
      case FEATURE.PAUSED:
        await runCommand(client, jdId, on ? 'pause' : 'resume');
        break;
      case FEATURE.SPEED_LIMIT:
        await setSpeedLimit(client, jdId, on);
        break;
      default:
        throw new Error(`Feature ${feature.external_id} is read-only`);
    }
    await this.gladys.publishState(feature.external_id, on ? 1 : 0);
    this.afterCommand(jdId);
  }

  /** Start, stop, pause or resume the downloads; resolves the new status. */
  async command(jdId, command) {
    await runCommand(this.requireClient(), jdId, command);
    const paused = command === 'pause' ? 1 : command === 'resume' || command === 'start' ? 0 : null;
    if (paused !== null) {
      await this.gladys.publishChangedStates([
        {
          device_feature_external_id: deviceIds(this.gladys, jdId).feature(FEATURE.PAUSED),
          state: paused,
        },
      ]);
    }
    this.afterCommand(jdId);
    return readStatus(this.requireClient(), jdId);
  }

  async addLinks(jdId, options) {
    const count = await addLinks(this.requireClient(), jdId, options);
    this.afterCommand(jdId);
    return count;
  }

  async checkForUpdate(jdId, options) {
    const result = await checkForUpdate(this.requireClient(), jdId, options);
    this.afterCommand(jdId);
    return result;
  }

  // A command changed the instance: the cached snapshot is stale. No scene
  // event here: a scene bound to it would loop through the integration.
  afterCommand(jdId) {
    this.snapshots.delete(jdId);
    this.onChange(jdId);
  }
}
