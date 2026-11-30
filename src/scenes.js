// -----------------------------------------------------------------------------
// Scene actions (manifest `scene_actions`).
//
// Each handler receives the RESOLVED fields (scene variables substituted,
// defaults applied, validated by the core) and resolves the declared
// `outputs`. `device` is the external_id of the JDownloader device chosen in
// the scene (`"source": "devices"`). Throwing fails this action only: the
// scene logs it and continues.
//
// Scene TRIGGERS are fired by the poll (see TRIGGERS in src/service.js),
// never as a consequence of these actions: a scene bound to them would loop.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { COMMANDS } from './jdownloader.js';

const logger = createLogger({ name: 'scenes' });

export const SCENE_ACTIONS = {
  async control_downloads(service, { fields }) {
    const jdId = service.resolveJdId(fields.device);
    if (!COMMANDS.includes(fields.command)) {
      throw new Error(`Unknown command: ${fields.command}`);
    }
    logger.info(`Scene action control_downloads <- ${fields.command}`);
    const status = await service.command(jdId, fields.command);
    return { status };
  },

  async add_links(service, { fields }) {
    const jdId = service.resolveJdId(fields.device);
    logger.info('Scene action add_links');
    const linkCount = await service.addLinks(jdId, {
      links: fields.links,
      packageName: fields.package_name,
      destinationFolder: fields.destination_folder,
      autostart: fields.autostart,
    });
    return { link_count: linkCount };
  },

  async check_for_update(service, { fields }) {
    const jdId = service.resolveJdId(fields.device);
    logger.info('Scene action check_for_update');
    const { available, restarted } = await service.checkForUpdate(jdId, {
      install: fields.install === true,
    });
    return { update_available: available, restarted };
  },
};
