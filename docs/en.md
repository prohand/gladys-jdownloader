# JDownloader

Monitor and control your [JDownloader](https://jdownloader.org) downloads from Gladys, through My.JDownloader: download speed, remaining size, download list, pause and speed limit, scenes on finished downloads, and a dashboard widget.

## Before you start

The integration reaches JDownloader through **My.JDownloader**, the free remote access service of JDownloader (JDownloader has no supported local API). It works wherever JDownloader runs (PC, NAS, server), as long as it is connected to My.JDownloader.

1. Create a free account on [my.jdownloader.org](https://my.jdownloader.org) and confirm your email.
2. In JDownloader, open **Settings → My.JDownloader**, enter the account email and password, and check that the status says **connected**.

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **JDownloader** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

Open the **Configuration** tab of the integration:

- **My.JDownloader email** and **password**: those of your account. The password only derives the encryption keys of the session (the My.JDownloader protocol): it is never sent as is, and never written in the logs.
- **Refresh interval**: how often each JDownloader is read, in seconds (60 by default, one minute minimum).

Save, then click **Test the connection**: the message lists the JDownloader instances online on the account.

## Devices

Every JDownloader online on the account shows up in the **Discovery** tab; add it to Gladys. A JDownloader device has these features:

| Feature                   | Description                                          |
| ------------------------- | ---------------------------------------------------- |
| Status                    | `running`, `paused`, `stopped`, `idle`, or `offline` |
| Download speed            | Current speed, in MB/s                               |
| Remaining to download     | Size left in the enabled, unfinished packages, in GB |
| Packages / Links          | Number of packages and links in the download list    |
| Links in the link grabber | Links waiting in the link grabber                    |
| Pause downloads           | Switch: pauses (on) or resumes (off) the downloads   |
| Speed limit               | Switch: enables the speed limit set in JDownloader   |

## Scenes and dashboards

**Triggers** (each one can be limited to one JDownloader):

- **Package downloaded**: a package has finished downloading. Variables: JDownloader name, package name, size (MB), download folder.
- **All downloads finished**: no package is left to download (e.g. turn off the computer).
- **JDownloader offline** / **JDownloader back online**: the instance lost or regained My.JDownloader (closed, computer off…).
- **JDownloader update available**: JDownloader found an update.

**Actions**:

- **Control the downloads**: start, stop, pause or resume. Output: the new status.
- **Add links**: sends links (separated by spaces, commas or new lines) to the link grabber, with an optional package name and download folder, and starts them if asked. Output: the number of links sent.
- **Check for a JDownloader update**: looks for an update, and installs it if asked (JDownloader restarts). Outputs: update available, restarted.

**Widget** — _JDownloader downloads_: choose a JDownloader in its settings. It shows the speed, the remaining size and the number of packages (live), the download list (current packages first), the status, the link grabber, the speed limit, the available update, and Start / Pause / Resume / Stop buttons.

## Limits

- Data goes through the My.JDownloader servers: an Internet connection is needed on both sides.
- An instance that is offline when Gladys starts only shows up in Discovery once it is back online; devices already added stay, with the `offline` status.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/prohand/gladys-jdownloader/issues).
