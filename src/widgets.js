// -----------------------------------------------------------------------------
// Dashboard widgets (manifest `widgets`).
//
// `downloads`: the essentials of one JDownloader — live speed, packages and
// remaining size tiles, the download list, the status, and start / pause /
// stop buttons. The content is declarative (the core renders it); every
// text is a multi-language object the core picks from.
//
// Each entry of WIDGETS is keyed by the widget `key` and exposes:
//   - get(service, { settings, language }): the content (`onWidgetGet`);
//   - action(service, { actionKey, params }): a tapped button (`onWidgetAction`).
// -----------------------------------------------------------------------------

import { createLogger, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { COMMANDS, STATUS } from './jdownloader.js';
import { FEATURE, deviceIds } from './devices/jdownloader.js';
import { COMMAND_DONE, STATUS_LABELS } from './i18n.js';

const logger = createLogger({ name: 'widgets' });

export const DOWNLOADS_WIDGET = 'downloads';

// A snapshot younger than this is shown as is, an older one is read again.
const SNAPSHOT_MAX_AGE_MS = 30_000;
const MAX_PACKAGES = 8;

const STATUS_COLORS = {
  [STATUS.RUNNING]: WIDGET_COLORS.SUCCESS,
  [STATUS.PAUSED]: WIDGET_COLORS.WARNING,
  [STATUS.STOPPED]: WIDGET_COLORS.NEUTRAL,
  [STATUS.IDLE]: WIDGET_COLORS.NEUTRAL,
  [STATUS.OFFLINE]: WIDGET_COLORS.DANGER,
};

const YES = { en: 'Yes', fr: 'Oui', de: 'Ja', es: 'Sí' };
const NO = { en: 'No', fr: 'Non', de: 'Nein', es: 'No' };
const ON = { en: 'On', fr: 'Activée', de: 'An', es: 'Activado' };
const OFF = { en: 'Off', fr: 'Désactivée', de: 'Aus', es: 'Desactivado' };

const BADGES = {
  running: {
    text: { en: 'Downloading', fr: 'En cours', de: 'Lädt', es: 'Descargando' },
    color: WIDGET_COLORS.PRIMARY,
  },
  finished: {
    text: { en: 'Finished', fr: 'Terminé', de: 'Fertig', es: 'Terminado' },
    color: WIDGET_COLORS.SUCCESS,
  },
  disabled: {
    text: { en: 'Disabled', fr: 'Désactivé', de: 'Deaktiviert', es: 'Desactivado' },
    color: WIDGET_COLORS.NEUTRAL,
  },
  queued: {
    text: { en: 'Queued', fr: 'En attente', de: 'Wartend', es: 'En cola' },
    color: WIDGET_COLORS.INFO,
  },
};

const UNITS = ['B', 'KB', 'MB', 'GB', 'TB'];

/** 1536 -> "1.5 KB" (binary multiples, like JDownloader shows them). */
export function formatBytes(bytes) {
  let value = Math.max(0, Number(bytes) || 0);
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const digits = unit === 0 || value >= 100 ? 0 : 1;
  return `${value.toFixed(digits)} ${UNITS[unit]}`;
}

function badgeOf(pkg) {
  if (pkg.finished) return BADGES.finished;
  if (!pkg.enabled) return BADGES.disabled;
  if (pkg.running) return BADGES.running;
  return BADGES.queued;
}

// Running packages first, then the queue, then the finished ones.
function rank(pkg) {
  if (pkg.running) return 0;
  if (!pkg.finished && pkg.enabled) return 1;
  if (!pkg.finished) return 2;
  return 3;
}

function packageItem(pkg) {
  const percent = pkg.bytesTotal > 0 ? Math.floor((pkg.bytesLoaded / pkg.bytesTotal) * 100) : 0;
  const size = `${formatBytes(pkg.bytesLoaded)} / ${formatBytes(pkg.bytesTotal)}`;
  return {
    title: pkg.name.length > 60 ? `${pkg.name.slice(0, 59)}…` : pkg.name || '—',
    subtitle: pkg.finished ? formatBytes(pkg.bytesTotal) : `${percent} % · ${size}`,
    badge: badgeOf(pkg),
  };
}

function text(value, variant = 'caption') {
  return { type: 'text', variant, text: value };
}

function button(label, icon, actionKey, device, style = 'secondary') {
  return { type: 'button', label, icon, style, action: { key: actionKey, params: { device } } };
}

function liveTiles(ids) {
  return [
    {
      type: 'value',
      label: { en: 'Speed', fr: 'Débit', de: 'Geschwindigkeit', es: 'Velocidad' },
      icon: 'download',
      device_feature: ids.feature(FEATURE.DOWNLOAD_SPEED),
    },
    {
      type: 'value',
      label: { en: 'Remaining', fr: 'Restant', de: 'Verbleibend', es: 'Restante' },
      icon: 'hard-drive',
      device_feature: ids.feature(FEATURE.REMAINING),
    },
    {
      type: 'value',
      label: { en: 'Packages', fr: 'Paquets', de: 'Pakete', es: 'Paquetes' },
      icon: 'package',
      device_feature: ids.feature(FEATURE.PACKAGES),
    },
  ];
}

/** Content of the `downloads` widget for one JDownloader. */
export async function buildDownloadsContent(service, externalId) {
  const jdId = externalId ? service.resolveJdId(externalId) : null;
  if (!jdId) {
    return {
      ttl_seconds: 300,
      components: [
        text({
          en: 'Choose a JDownloader in the widget settings.',
          fr: 'Choisissez un JDownloader dans les réglages du widget.',
          de: 'Wählen Sie einen JDownloader in den Widget-Einstellungen.',
          es: 'Elija un JDownloader en los ajustes del widget.',
        }),
      ],
    };
  }
  const ids = deviceIds(service.gladys, jdId);
  const snapshot = await service.getSnapshot(jdId, SNAPSHOT_MAX_AGE_MS);
  const name = service.instanceName(jdId);

  if (!snapshot) {
    return {
      ttl_seconds: 60,
      components: [
        text(name, 'heading'),
        {
          type: 'status',
          items: [
            {
              label: { en: 'Status', fr: 'État', de: 'Status', es: 'Estado' },
              icon: 'power',
              value: STATUS_LABELS.offline,
              color: STATUS_COLORS.offline,
            },
          ],
        },
      ],
    };
  }

  const packages = [...snapshot.packages].sort((a, b) => rank(a) - rank(b)).slice(0, MAX_PACKAGES);
  const components = [text(name, 'heading'), ...liveTiles(ids)];
  if (packages.length > 0) {
    components.push({ type: 'card-list', display: 'list', items: packages.map(packageItem) });
  } else {
    components.push(
      text({
        en: 'The download list is empty.',
        fr: 'La liste des téléchargements est vide.',
        de: 'Die Download-Liste ist leer.',
        es: 'La lista de descargas está vacía.',
      }),
    );
  }
  components.push({
    type: 'status',
    items: [
      {
        label: { en: 'Status', fr: 'État', de: 'Status', es: 'Estado' },
        icon: 'activity',
        value: STATUS_LABELS[snapshot.status],
        color: STATUS_COLORS[snapshot.status],
      },
      {
        label: { en: 'Link grabber', fr: 'Capteur de liens', de: 'Linksammler', es: 'Capturador' },
        icon: 'link',
        value: snapshot.linkgrabberCount,
        color: WIDGET_COLORS.NEUTRAL,
      },
      {
        label: { en: 'Speed limit', fr: 'Limite de débit', de: 'Tempolimit', es: 'Límite' },
        icon: 'sliders',
        value: snapshot.speedLimit ? ON : OFF,
        color: snapshot.speedLimit ? WIDGET_COLORS.WARNING : WIDGET_COLORS.NEUTRAL,
      },
      {
        label: {
          en: 'Update available',
          fr: 'Mise à jour disponible',
          de: 'Update verfügbar',
          es: 'Actualización disponible',
        },
        icon: 'refresh-cw',
        value: snapshot.updateAvailable ? YES : NO,
        color: snapshot.updateAvailable ? WIDGET_COLORS.INFO : WIDGET_COLORS.NEUTRAL,
      },
    ],
  });

  const device = ids.device;
  if (snapshot.status === STATUS.RUNNING || snapshot.status === STATUS.PAUSED) {
    components.push(
      snapshot.paused
        ? button(
            { en: 'Resume', fr: 'Reprendre', de: 'Fortsetzen', es: 'Reanudar' },
            'play',
            'resume',
            device,
            'primary',
          )
        : button({ en: 'Pause', fr: 'Pause', de: 'Pause', es: 'Pausa' }, 'pause', 'pause', device),
      button(
        { en: 'Stop', fr: 'Arrêter', de: 'Stoppen', es: 'Detener' },
        'square',
        'stop',
        device,
        'danger',
      ),
    );
  } else {
    components.push(
      button(
        { en: 'Start', fr: 'Démarrer', de: 'Starten', es: 'Iniciar' },
        'play',
        'start',
        device,
        'primary',
      ),
    );
  }

  // The live tiles follow the published states on their own; the list and
  // the status are pulled again at this pace, or on a nudge after a poll.
  return { ttl_seconds: 60, components };
}

export const WIDGETS = {
  [DOWNLOADS_WIDGET]: {
    async get(service, { settings }) {
      logger.debug(`onWidgetGet <- ${DOWNLOADS_WIDGET}`);
      return buildDownloadsContent(service, settings?.device);
    },

    // `params` are the ones declared in the content (never user input).
    async action(service, { actionKey, params }) {
      logger.info(`onWidgetAction <- ${DOWNLOADS_WIDGET}.${actionKey}`);
      if (!COMMANDS.includes(actionKey)) {
        throw new Error(`Unknown widget action: ${actionKey}`);
      }
      await service.command(service.resolveJdId(params?.device), actionKey);
      return COMMAND_DONE[actionKey];
    },
  },
};

/**
 * Freshness nudge: ask the core to re-pull every widget now (rate-limited
 * core-side to 1 per 10 s per widget, dropped while disconnected).
 */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
