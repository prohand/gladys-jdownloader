// -----------------------------------------------------------------------------
// Device registry and dispatch helpers.
//
// The integration has a single device type, one JDownloader instance of the
// My.JDownloader account (see ./jdownloader.js). Gladys calls onPoll for
// each created device; this module routes it to the service at the interval
// the user chose.
// -----------------------------------------------------------------------------

import { DEVICE_POLL_FREQUENCIES } from '@gladysassistant/integration-sdk';
import { jdIdFromExternalId } from './jdownloader.js';

export {
  DEVICE_TYPE,
  FEATURE,
  buildDevice,
  buildStates,
  jdIdFromExternalId,
} from './jdownloader.js';

// Gladys' poll ticks drift by a few milliseconds: a read due within the next
// half-minute runs now, so a 300 s interval does not slip to 360 s.
const POLL_TOLERANCE_MS = DEVICE_POLL_FREQUENCIES.EVERY_MINUTES / 2;

/**
 * Create the `onPoll` dispatcher: read the JDownloader behind the polled
 * device, at the refresh interval the user chose (`poll_frequency` config,
 * in seconds).
 *
 * Gladys polls a device at most once a minute (DEVICE_POLL_FREQUENCIES):
 * the devices declare that minute, and the slower interval of the config is
 * applied here by skipping the polls in between, so the user can change it
 * at any time without re-creating the devices.
 *
 * Resolves `true` when the device was read, `false` when the poll was
 * skipped. A read that throws is retried at the next poll.
 */
export function createPoller() {
  const lastReads = new Map();
  return async function pollDevice(gladys, service, device, config) {
    const jdId = jdIdFromExternalId(gladys, device.external_id);
    if (!jdId) {
      return false;
    }
    const now = Date.now();
    const lastRead = lastReads.get(jdId);
    if (
      lastRead !== undefined &&
      now - lastRead < config.poll_frequency * 1000 - POLL_TOLERANCE_MS
    ) {
      return false;
    }
    await service.poll(jdId);
    lastReads.set(jdId, now);
    return true;
  };
}
