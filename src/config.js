// -----------------------------------------------------------------------------
// Integration configuration.
//
// The configuration is filled in by the user in Gladys, from the `config_schema`
// declared in `gladys-assistant-integration.json`. The SDK fetches it for you
// (`gladys.getConfig()`) and notifies you of every change through
// `gladys.onConfigUpdated()`.
//
// This module only provides defaults and normalizes the received object, so the
// rest of the code never has to deal with `undefined`.
// -----------------------------------------------------------------------------

// Defaults: they MUST stay consistent with the `default` values declared in the
// `config_schema` of the manifest.
export const DEFAULT_CONFIG = {
  // My.JDownloader account (https://my.jdownloader.org).
  email: '',
  password: '',
  // Seconds between two reads of each JDownloader. Gladys polls at most once
  // a minute: slower intervals are applied by skipping polls (see
  // createPoller in src/devices/index.js).
  poll_frequency: 60,
};

const MIN_POLL_SECONDS = 60;

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const pollFrequency = Number(raw.poll_frequency ?? DEFAULT_CONFIG.poll_frequency);
  return {
    ...DEFAULT_CONFIG,
    ...raw,
    // My.JDownloader logins are case-insensitive emails; stray spaces from a
    // copy-paste would change the derived secrets.
    email: String(raw.email ?? '').trim(),
    password: String(raw.password ?? ''),
    // Config may arrive as strings from a form.
    poll_frequency: Number.isFinite(pollFrequency)
      ? Math.max(MIN_POLL_SECONDS, pollFrequency)
      : DEFAULT_CONFIG.poll_frequency,
  };
}
