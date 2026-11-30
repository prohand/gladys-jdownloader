# JDownloader

Überwachen und steuern Sie Ihre [JDownloader](https://jdownloader.org)-Downloads aus Gladys über My.JDownloader: Geschwindigkeit, Restgröße, Download-Liste, Pause und Tempolimit, Szenen bei fertigen Downloads und ein Dashboard-Widget.

## Bevor Sie beginnen

Die Integration erreicht JDownloader über **My.JDownloader**, den kostenlosen Fernzugriffsdienst von JDownloader (JDownloader hat keine offizielle lokale API). Sie funktioniert überall, wo JDownloader läuft (PC, NAS, Server), solange er mit My.JDownloader verbunden ist.

1. Legen Sie ein kostenloses Konto auf [my.jdownloader.org](https://my.jdownloader.org) an und bestätigen Sie Ihre E-Mail.
2. Öffnen Sie in JDownloader **Einstellungen → My.JDownloader**, geben Sie E-Mail und Passwort des Kontos ein und prüfen Sie, dass der Status **verbunden** lautet.

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store der externen Integrationen.
2. Suchen Sie **JDownloader** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container gestartet ist: Die Integration erscheint in der Liste.

## Konfiguration

Öffnen Sie den Reiter **Konfiguration** der Integration:

- **My.JDownloader-E-Mail** und **-Passwort**: die Ihres Kontos. Das Passwort dient nur zum Ableiten der Sitzungsschlüssel (My.JDownloader-Protokoll): Es wird nie im Klartext gesendet und nie in die Protokolle geschrieben.
- **Aktualisierungsintervall**: wie oft jeder JDownloader gelesen wird, in Sekunden (standardmäßig 60, mindestens eine Minute).

Speichern Sie und klicken Sie auf **Verbindung testen**: Die Meldung listet die JDownloader auf, die im Konto online sind.

## Geräte

Jeder im Konto online verfügbare JDownloader erscheint im Reiter **Erkennung**; fügen Sie ihn zu Gladys hinzu. Ein JDownloader-Gerät hat diese Funktionen:

| Funktion             | Beschreibung                                                   |
| -------------------- | -------------------------------------------------------------- |
| Status               | `running`, `paused`, `stopped`, `idle` oder `offline`          |
| Download-Tempo       | Aktuelle Geschwindigkeit in MB/s                               |
| Noch herunterzuladen | Restgröße der aktiven, unfertigen Pakete in GB                 |
| Pakete / Links       | Anzahl der Pakete und Links in der Download-Liste              |
| Links im Linksammler | Links, die im Linksammler warten                               |
| Downloads pausieren  | Schalter: pausiert (an) oder setzt fort (aus)                  |
| Tempolimit           | Schalter: aktiviert das in JDownloader eingestellte Tempolimit |

## Szenen und Dashboards

**Auslöser** (jeder lässt sich auf einen JDownloader beschränken):

- **Paket heruntergeladen**: Ein Paket ist fertig. Variablen: Name des JDownloaders, Paketname, Größe (MB), Zielordner.
- **Alle Downloads fertig**: Kein Paket ist mehr herunterzuladen (z. B. um den Rechner auszuschalten).
- **JDownloader offline** / **JDownloader wieder online**: Die Instanz hat My.JDownloader verloren oder wiedergefunden (geschlossen, Rechner aus…).
- **JDownloader-Update verfügbar**: JDownloader hat ein Update gefunden.

**Aktionen**:

- **Downloads steuern**: starten, stoppen, pausieren oder fortsetzen. Ausgabe: der neue Status.
- **Links hinzufügen**: sendet Links (getrennt durch Leerzeichen, Kommas oder Zeilenumbrüche) an den Linksammler, mit optionalem Paketnamen und Zielordner, und startet sie auf Wunsch. Ausgabe: Anzahl der gesendeten Links.
- **Nach JDownloader-Update suchen**: sucht ein Update und installiert es auf Wunsch (JDownloader startet neu). Ausgaben: Update verfügbar, neu gestartet.

**Widget** — _JDownloader-Downloads_: Wählen Sie in den Einstellungen einen JDownloader. Es zeigt Geschwindigkeit, Restgröße und Paketanzahl (live), die Download-Liste (laufende Pakete zuerst), den Status, den Linksammler, das Tempolimit, ein verfügbares Update sowie die Tasten Starten / Pause / Fortsetzen / Stoppen.

## Grenzen

- Die Daten laufen über die My.JDownloader-Server: Auf beiden Seiten ist eine Internetverbindung nötig.
- Eine beim Start von Gladys offline Instanz erscheint erst in der Erkennung, wenn sie wieder online ist; bereits hinzugefügte Geräte bleiben mit dem Status `offline`.

## Hilfe

Eine Frage oder ein Problem? Fragen Sie im [Gladys-Community-Forum](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/prohand/gladys-jdownloader/issues).
