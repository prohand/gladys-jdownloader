// -----------------------------------------------------------------------------
// Device type: one JDownloader instance of the My.JDownloader account.
//
// The platform id is the My.JDownloader device id (stable for the life of
// the installation, unlike its name, which the user can change).
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
  DEVICE_POLL_FREQUENCIES,
} from '@gladysassistant/integration-sdk';

export const DEVICE_TYPE = 'jdownloader';

// Feature keys: forever, Gladys keys the history on them.
export const FEATURE = {
  STATUS: 'status',
  DOWNLOAD_SPEED: 'download-speed',
  REMAINING: 'remaining',
  PACKAGES: 'packages',
  LINKS: 'links',
  LINKGRABBER: 'linkgrabber-links',
  PAUSED: 'paused',
  SPEED_LIMIT: 'speed-limit',
};

const BYTES_PER_MB = 1024 * 1024;
const BYTES_PER_GB = 1024 * BYTES_PER_MB;

const round2 = (value) => Math.round(value * 100) / 100;

export function deviceIds(gladys, jdId) {
  return gladys.externalIds(DEVICE_TYPE, jdId);
}

/**
 * The My.JDownloader device id of a Gladys device external_id, or null when
 * the device is not a JDownloader of this integration.
 */
export function jdIdFromExternalId(gladys, externalId) {
  const prefix = deviceIds(gladys, '').device;
  if (typeof externalId !== 'string' || !externalId.startsWith(prefix)) {
    return null;
  }
  const rest = externalId.slice(prefix.length);
  // A feature external_id carries the device id plus ':<feature>'.
  const [jdId] = rest.split(':');
  return jdId || null;
}

function counter(name, externalId) {
  return {
    name,
    external_id: externalId,
    category: DEVICE_FEATURE_CATEGORIES.COUNTER_SENSOR,
    type: DEVICE_FEATURE_TYPES.SENSOR.INTEGER,
    min: 0,
    max: 1000000,
    read_only: true,
    has_feedback: false,
    keep_history: true,
  };
}

/** Discovery payload of one JDownloader (`{ id, name }` from My.JDownloader). */
export function buildDevice(gladys, jd) {
  const ids = deviceIds(gladys, jd.id);
  return {
    name: jd.name ? `JDownloader ${jd.name}` : 'JDownloader',
    external_id: ids.device,
    // Gladys polls once a minute at most; the user's slower interval is
    // applied by skipping polls (see createPoller in ./index.js).
    should_poll: true,
    poll_frequency: DEVICE_POLL_FREQUENCIES.EVERY_MINUTES,
    features: [
      {
        name: 'Status',
        external_id: ids.feature(FEATURE.STATUS),
        category: DEVICE_FEATURE_CATEGORIES.TEXT,
        type: DEVICE_FEATURE_TYPES.TEXT.TEXT,
        min: 0,
        max: 0,
        read_only: true,
        has_feedback: false,
        keep_history: false,
      },
      {
        name: 'Download speed',
        external_id: ids.feature(FEATURE.DOWNLOAD_SPEED),
        category: DEVICE_FEATURE_CATEGORIES.DATARATE,
        type: DEVICE_FEATURE_TYPES.DATARATE.RATE,
        unit: DEVICE_FEATURE_UNITS.MEGABYTES_PER_SECOND,
        min: 0,
        max: 10000,
        read_only: true,
        has_feedback: false,
        keep_history: true,
      },
      {
        name: 'Remaining to download',
        external_id: ids.feature(FEATURE.REMAINING),
        category: DEVICE_FEATURE_CATEGORIES.DATA,
        type: DEVICE_FEATURE_TYPES.DATA.SIZE,
        unit: DEVICE_FEATURE_UNITS.GIGABYTE,
        min: 0,
        max: 1000000,
        read_only: true,
        has_feedback: false,
        keep_history: true,
      },
      counter('Packages', ids.feature(FEATURE.PACKAGES)),
      counter('Links', ids.feature(FEATURE.LINKS)),
      counter('Links in the link grabber', ids.feature(FEATURE.LINKGRABBER)),
      {
        name: 'Pause downloads',
        external_id: ids.feature(FEATURE.PAUSED),
        category: DEVICE_FEATURE_CATEGORIES.SWITCH,
        type: DEVICE_FEATURE_TYPES.SWITCH.BINARY,
        min: 0,
        max: 1,
        read_only: false,
        has_feedback: true,
        keep_history: true,
      },
      {
        name: 'Speed limit',
        external_id: ids.feature(FEATURE.SPEED_LIMIT),
        category: DEVICE_FEATURE_CATEGORIES.SWITCH,
        type: DEVICE_FEATURE_TYPES.SWITCH.BINARY,
        min: 0,
        max: 1,
        read_only: false,
        has_feedback: true,
        keep_history: true,
      },
    ],
  };
}

/** States of a snapshot, in the publishStates format. */
export function buildStates(gladys, jdId, snapshot) {
  const ids = deviceIds(gladys, jdId);
  const state = (key, value) => ({ device_feature_external_id: ids.feature(key), state: value });
  return [
    { device_feature_external_id: ids.feature(FEATURE.STATUS), text: snapshot.status },
    state(FEATURE.DOWNLOAD_SPEED, round2(snapshot.speedBps / BYTES_PER_MB)),
    state(FEATURE.REMAINING, round2(snapshot.bytesRemaining / BYTES_PER_GB)),
    state(FEATURE.PACKAGES, snapshot.packageCount),
    state(FEATURE.LINKS, snapshot.linkCount),
    state(FEATURE.LINKGRABBER, snapshot.linkgrabberCount),
    state(FEATURE.PAUSED, snapshot.paused ? 1 : 0),
    state(FEATURE.SPEED_LIMIT, snapshot.speedLimit ? 1 : 0),
  ];
}

/** States published when the instance is not reachable. */
export function buildOfflineStates(gladys, jdId) {
  const ids = deviceIds(gladys, jdId);
  return [
    { device_feature_external_id: ids.feature(FEATURE.STATUS), text: 'offline' },
    { device_feature_external_id: ids.feature(FEATURE.DOWNLOAD_SPEED), state: 0 },
  ];
}

/** The feature key of a feature external_id (e.g. 'paused'). */
export function featureKey(featureExternalId) {
  return String(featureExternalId).split(':').pop();
}
