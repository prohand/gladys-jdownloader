// -----------------------------------------------------------------------------
// Texts shown to the user by the code (action messages, connection status,
// widget), in the four languages of the manifest. Gladys picks the language
// of the user from these multi-language objects.
// -----------------------------------------------------------------------------

export const MESSAGES = {
  missingCredentials: {
    en: 'Enter the email and password of your My.JDownloader account.',
    fr: 'Saisissez l’e-mail et le mot de passe de votre compte My.JDownloader.',
    de: 'Geben Sie E-Mail und Passwort Ihres My.JDownloader-Kontos ein.',
    es: 'Introduzca el correo y la contraseña de su cuenta My.JDownloader.',
  },
  authFailed: {
    en: 'My.JDownloader refused the email or password (or the email is not confirmed).',
    fr: 'My.JDownloader a refusé l’e-mail ou le mot de passe (ou l’e-mail n’est pas confirmé).',
    de: 'My.JDownloader hat E-Mail oder Passwort abgelehnt (oder die E-Mail ist nicht bestätigt).',
    es: 'My.JDownloader rechazó el correo o la contraseña (o el correo no está confirmado).',
  },
  unreachable: {
    en: 'My.JDownloader cannot be reached, check the integration logs.',
    fr: 'My.JDownloader est injoignable, consultez les logs de l’intégration.',
    de: 'My.JDownloader ist nicht erreichbar, prüfen Sie die Protokolle der Integration.',
    es: 'No se puede acceder a My.JDownloader, consulte los registros de la integración.',
  },
  noInstance: {
    en: 'Connected, but no JDownloader is online on this account: start JDownloader and link it to My.JDownloader.',
    fr: 'Connecté, mais aucun JDownloader n’est en ligne sur ce compte : lancez JDownloader et reliez-le à My.JDownloader.',
    de: 'Verbunden, aber kein JDownloader ist in diesem Konto online: starten Sie JDownloader und verbinden Sie ihn mit My.JDownloader.',
    es: 'Conectado, pero ningún JDownloader está en línea en esta cuenta: inicie JDownloader y vincúlelo a My.JDownloader.',
  },
};

/** "Connected: 2 JDownloader online (Home, NAS)." */
export function connectedMessage(names) {
  const list = names.join(', ');
  return {
    en: `Connected: ${names.length} JDownloader online (${list}).`,
    fr: `Connecté : ${names.length} JDownloader en ligne (${list}).`,
    de: `Verbunden: ${names.length} JDownloader online (${list}).`,
    es: `Conectado: ${names.length} JDownloader en línea (${list}).`,
  };
}

export const STATUS_LABELS = {
  running: { en: 'Downloading', fr: 'Téléchargement', de: 'Lädt herunter', es: 'Descargando' },
  paused: { en: 'Paused', fr: 'En pause', de: 'Pausiert', es: 'En pausa' },
  stopped: { en: 'Stopped', fr: 'Arrêté', de: 'Gestoppt', es: 'Detenido' },
  idle: { en: 'Idle', fr: 'Inactif', de: 'Untätig', es: 'Inactivo' },
  offline: { en: 'Offline', fr: 'Hors ligne', de: 'Offline', es: 'Desconectado' },
};

export const COMMAND_DONE = {
  start: {
    en: 'Downloads started',
    fr: 'Téléchargements lancés',
    de: 'Downloads gestartet',
    es: 'Descargas iniciadas',
  },
  stop: {
    en: 'Downloads stopped',
    fr: 'Téléchargements arrêtés',
    de: 'Downloads gestoppt',
    es: 'Descargas detenidas',
  },
  pause: {
    en: 'Downloads paused',
    fr: 'Téléchargements en pause',
    de: 'Downloads pausiert',
    es: 'Descargas en pausa',
  },
  resume: {
    en: 'Downloads resumed',
    fr: 'Téléchargements repris',
    de: 'Downloads fortgesetzt',
    es: 'Descargas reanudadas',
  },
};
