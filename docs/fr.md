# JDownloader

Suivez et pilotez vos téléchargements [JDownloader](https://jdownloader.org) depuis Gladys, via My.JDownloader : débit, taille restante, liste des téléchargements, pause et limite de débit, scènes sur les téléchargements terminés et widget de tableau de bord.

## Avant de commencer

L’intégration joint JDownloader via **My.JDownloader**, le service gratuit d’accès à distance de JDownloader (JDownloader n’a pas d’API locale officielle). Elle fonctionne quel que soit l’endroit où tourne JDownloader (PC, NAS, serveur), du moment qu’il est connecté à My.JDownloader.

1. Créez un compte gratuit sur [my.jdownloader.org](https://my.jdownloader.org) et confirmez votre e-mail.
2. Dans JDownloader, ouvrez **Paramètres → My.JDownloader**, saisissez l’e-mail et le mot de passe du compte et vérifiez que l’état indique **connecté**.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis le store des intégrations externes.
2. Cherchez **JDownloader** et cliquez sur **Installer**.
3. Attendez le démarrage du conteneur : l’intégration apparaît dans la liste.

## Configuration

Ouvrez l’onglet **Configuration** de l’intégration :

- **E-mail** et **mot de passe My.JDownloader** : ceux de votre compte. Le mot de passe sert seulement à dériver les clés de chiffrement de la session (protocole My.JDownloader) : il n’est jamais envoyé tel quel, ni écrit dans les logs.
- **Intervalle de rafraîchissement** : fréquence de lecture de chaque JDownloader, en secondes (60 par défaut, une minute minimum).

Enregistrez, puis cliquez sur **Tester la connexion** : le message liste les JDownloader en ligne sur le compte.

## Appareils

Chaque JDownloader en ligne sur le compte apparaît dans l’onglet **Découverte** ; ajoutez-le à Gladys. Un appareil JDownloader a ces fonctionnalités :

| Fonctionnalité                 | Description                                                      |
| ------------------------------ | ---------------------------------------------------------------- |
| État                           | `running`, `paused`, `stopped`, `idle` ou `offline`              |
| Débit                          | Vitesse de téléchargement actuelle, en Mo/s                      |
| Reste à télécharger            | Taille restante des paquets actifs non terminés, en Go           |
| Paquets / Liens                | Nombre de paquets et de liens dans la liste des téléchargements  |
| Liens dans le capteur de liens | Liens en attente dans le capteur de liens                        |
| Pause des téléchargements      | Interrupteur : met en pause (activé) ou reprend (désactivé)      |
| Limite de débit                | Interrupteur : active la limite de débit réglée dans JDownloader |

## Scènes et tableaux de bord

**Déclencheurs** (chacun peut être limité à un JDownloader) :

- **Paquet téléchargé** : un paquet a fini de se télécharger. Variables : nom du JDownloader, nom du paquet, taille (Mo), dossier de destination.
- **Tous les téléchargements terminés** : plus aucun paquet à télécharger (par exemple pour éteindre l’ordinateur).
- **JDownloader hors ligne** / **JDownloader de nouveau en ligne** : l’instance a perdu ou retrouvé My.JDownloader (fermée, ordinateur éteint…).
- **Mise à jour JDownloader disponible** : JDownloader a trouvé une mise à jour.

**Actions** :

- **Piloter les téléchargements** : démarrer, arrêter, mettre en pause ou reprendre. Sortie : le nouvel état.
- **Ajouter des liens** : envoie des liens (séparés par des espaces, des virgules ou des retours à la ligne) au capteur de liens, avec un nom de paquet et un dossier de destination facultatifs, et les lance si demandé. Sortie : le nombre de liens envoyés.
- **Chercher une mise à jour de JDownloader** : cherche une mise à jour et l’installe si demandé (JDownloader redémarre). Sorties : mise à jour disponible, redémarré.

**Widget** — _Téléchargements JDownloader_ : choisissez un JDownloader dans ses réglages. Il affiche le débit, la taille restante et le nombre de paquets (en direct), la liste des téléchargements (paquets en cours d’abord), l’état, le capteur de liens, la limite de débit, la mise à jour disponible, et les boutons Démarrer / Pause / Reprendre / Arrêter.

## Limites

- Les données passent par les serveurs My.JDownloader : une connexion Internet est nécessaire des deux côtés.
- Une instance hors ligne au démarrage de Gladys n’apparaît dans Découverte qu’une fois de retour en ligne ; les appareils déjà ajoutés restent, avec l’état `offline`.

## Aide

Une question, un problème ? Demandez sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/prohand/gladys-jdownloader/issues).
