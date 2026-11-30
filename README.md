# JDownloader

Monitor and control your JDownloader downloads from Gladys, through the My.JDownloader cloud API: download speed, remaining size, download list, pause and speed limit switches, scene triggers (package downloaded, all downloads finished, JDownloader offline/online, update available), scene actions (control the downloads, add links, check for an update) and a dashboard widget.

_Suivez et pilotez vos téléchargements JDownloader depuis Gladys, via My.JDownloader._

An external integration for [Gladys Assistant](https://gladysassistant.com), built with the official SDK [`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js) (`^0.16.1`), from the [official JavaScript template](https://github.com/GladysAssistant/integration-template-js).

> Status: in development. Follow the progress in the [issues](https://github.com/prohand/gladys-jdownloader/issues).

## Install

From Gladys: **Integrations** → external integrations store → **JDownloader** → **Install**.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

## Develop

```bash
npm install
npm test
npm run lint
npm run format:check
```

The tests run against the SDK's fake Gladys and an in-memory My.JDownloader server (`test/helpers/`), without network.

Edit in the browser: https://github.dev/prohand/gladys-jdownloader · Open in a codespace: https://codespaces.new/prohand/gladys-jdownloader

The Docker image is published by the **Release** workflow as `ghcr.io/prohand/gladys-jdownloader:1.0.0`. SDK reference: [SDK README](https://github.com/GladysAssistant/integration-sdk-js#readme). Manifest and release process: [template README](https://github.com/GladysAssistant/integration-template-js#readme).

## License

[Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0)
