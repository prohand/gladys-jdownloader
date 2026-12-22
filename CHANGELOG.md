# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.1] - 2026-12-22

- Maintenance release, no functional change.

## [1.1.0] - 2026-11-30

### Added

- First version of the JDownloader integration, created from the Gladys JavaScript template.
- My.JDownloader cloud client (signed and AES-encrypted requests, session renewal), without any dependency.
- One device per JDownloader of the account: status, download speed, remaining size, packages, links, links in the link grabber, and the pause and speed limit switches.
- Scene triggers: package downloaded, all downloads finished, JDownloader offline, JDownloader back online, update available.
- Scene actions: control the downloads (start, stop, pause, resume), add links, check for a JDownloader update (and install it).
- "JDownloader downloads" dashboard widget: live speed, remaining size and packages, download list, status, start / pause / stop buttons.
- "Test the connection" button in the configuration.
- Manifest, messages and documentation in English, French, German and Spanish.

### Changed

- SDK `@gladysassistant/integration-sdk` checked at its latest version (0.16.1).

### Removed

- The template examples: demo devices, Open-Meteo weather station, their actions, triggers, widget and tests.

[Unreleased]: https://github.com/prohand/gladys-jdownloader/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/prohand/gladys-jdownloader/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/prohand/gladys-jdownloader/releases/tag/v1.1.0
