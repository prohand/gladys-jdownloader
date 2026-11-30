// -----------------------------------------------------------------------------
// SDK handlers of the integration, registered on a Gladys client.
//
// Kept apart from index.js so the tests register the very same handlers on
// the SDK's fake Gladys (createFakeGladys) and drive them end to end.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { normalizeConfig } from './config.js';
import { createPoller } from './devices/index.js';
import { JDownloaderService } from './service.js';
import { SCENE_ACTIONS } from './scenes.js';
import { WIDGETS, refreshWidgets } from './widgets.js';

const logger = createLogger({ name: 'app' });

// Keys of the manifest `actions` (Configuration screen buttons).
export const ACTIONS = {
  TEST_CONNECTION: 'test_connection',
};

/**
 * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
 * @param {{ createClient?: Function }} [options] `createClient` builds the
 *   My.JDownloader client (the tests inject one bound to a fake server).
 */
export function registerHandlers(gladys, { createClient } = {}) {
  let config = normalizeConfig();
  const service = new JDownloaderService(gladys, {
    createClient,
    // A poll or a command changed what the widget shows.
    onChange: () => refreshWidgets(gladys),
  });
  service.setConfig(config);

  // --- Discovery: list the JDownloader instances of the account -------------
  gladys.onScanRequest(async () => {
    logger.info('onScanRequest -> listing the JDownloader instances');
    await service.discover();
  });

  // --- Commands: the pause and speed limit switches --------------------------
  gladys.onSetValue(async (device, feature, value) => {
    logger.info(`onSetValue <- ${feature.external_id} = ${value}`);
    await service.setValue(device, feature, value);
  });

  // --- Polling ----------------------------------------------------------------
  const pollDevice = createPoller();
  gladys.onPoll(async (device) => {
    if (!(await pollDevice(gladys, service, device, config))) {
      logger.debug(`onPoll skipped (not due) for ${device.external_id}`);
    }
  });

  // --- Manifest actions (Configuration screen) --------------------------------
  // Throwing shows the message under the button: a failed test says why.
  gladys.onAction(ACTIONS.TEST_CONNECTION, async () => {
    const { ok, message } = await service.discover();
    if (!ok) {
      throw new Error(message.en);
    }
    return message;
  });

  // --- Scene actions ----------------------------------------------------------
  for (const [actionKey, handler] of Object.entries(SCENE_ACTIONS)) {
    gladys.onSceneAction(actionKey, (fields) => handler(service, { fields }));
  }

  // --- Dashboard widgets ------------------------------------------------------
  for (const [widgetKey, widget] of Object.entries(WIDGETS)) {
    gladys.onWidgetGet(widgetKey, (request) => widget.get(service, request));
    gladys.onWidgetAction(widgetKey, (actionKey, params, { settings }) =>
      widget.action(service, { actionKey, params, settings }),
    );
  }

  // --- Configuration updated by the user --------------------------------------
  gladys.onConfigUpdated(async (newConfig) => {
    logger.info('onConfigUpdated -> new configuration received');
    config = normalizeConfig(newConfig);
    service.setConfig(config);
    await service.discover();
    refreshWidgets(gladys);
  });

  // --- Connection lifecycle ---------------------------------------------------
  gladys.on('connected', async () => {
    try {
      config = normalizeConfig(await gladys.getConfig());
      service.setConfig(config);
      await service.discover();
      // Nudges sent while the socket was down were dropped: re-sync.
      refreshWidgets(gladys);
    } catch (err) {
      logger.error('Post-connection initialization failed', err);
      await gladys
        .setConnectionStatus(false, {
          en: 'Initialization failed, check the integration logs.',
          fr: 'L’initialisation a échoué, consultez les logs de l’intégration.',
          de: 'Die Initialisierung ist fehlgeschlagen, prüfen Sie die Protokolle der Integration.',
          es: 'La inicialización falló, consulte los registros de la integración.',
        })
        .catch(() => {});
    }
  });

  return {
    service,
    get config() {
      return config;
    },
    async stop() {
      await service.client?.disconnect().catch(() => {});
    },
  };
}
