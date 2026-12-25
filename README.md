<div align="center">

<h1><picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/banner-light.svg">
  <img src="docs/banner-dark.svg" width="100%" alt="GulaDrop: send files and text straight from one browser to another">
</picture></h1>

Scan a QR code and send. No app to install on your phone, no account,<br>
and your files never pass through a server.

[![CI](https://img.shields.io/github/actions/workflow/status/Yunnie-pin/GulaDrop/ci.yml?branch=main&label=CI&style=flat-square&labelColor=2a1458)](https://github.com/Yunnie-pin/GulaDrop/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/Yunnie-pin/GulaDrop?style=flat-square&labelColor=2a1458&color=6a3fd0)](https://github.com/Yunnie-pin/GulaDrop/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-ffb3cf?style=flat-square&labelColor=2a1458)](LICENSE)

[Run it](#run-it) · [How it works](#how-it-works) · [Host it](#host-it) · [Development](#development) · [Contributing](CONTRIBUTING.md)

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/transfer-light.webp">
  <img src="docs/transfer-dark.webp" width="100%" alt="A laptop sending a video to a phone: six of ten sugar cubes are full, and text from the phone waits to be copied">
</picture>

</div>

## Features

- **Both ways at once**: either device can send files or text, even while receiving
- **You decide**: nothing is sent until the receiver accepts, all of it or only some files, and either side can cancel midway
- **Whole folders**: a folder arrives as one item and is saved as a ZIP with its subfolders
- **Keep adding**: files you add during a transfer wait in line and go next
- **Checked on arrival**: every file is verified with SHA-256
- **Large files**: over HTTPS, files go to disk while they arrive instead of filling up memory
- **Save all at once**: many files become one ZIP, made on your own device
- **Share from the phone**: over HTTPS, send a received photo to your photo library or another app
- **One program**: a single 7 MB file with the page built in, or a 10 MB Docker image
- **Indonesian and English**, with light and dark modes

<table>
<tr>
<td width="33%"><picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/offer-light.webp">
  <img src="docs/offer-dark.webp" width="100%" alt="Phone asking whether to accept three files from the laptop">
</picture></td>
<td width="33%"><picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/received-light.webp">
  <img src="docs/received-dark.webp" width="100%" alt="Phone listing three received files, each with a Save button">
</picture></td>
<td width="33%"><picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/text-light.webp">
  <img src="docs/text-dark.webp" width="100%" alt="Phone with a message typed and a Send text button">
</picture></td>
</tr>
<tr>
<td align="center"><sub><b>Accept</b> or decline an offer</sub></td>
<td align="center"><sub><b>Save</b> what arrived</sub></td>
<td align="center"><sub><b>Send text</b> to copy elsewhere</sub></td>
</tr>
</table>

## Run it

Start GulaDrop on one computer. The other device only needs a browser on the same Wi-Fi.

**Program**: download the file for your system from the [releases](https://github.com/Yunnie-pin/GulaDrop/releases) and run it. The programs are not signed, so the first start needs a little help:

- **Windows**: in the SmartScreen window, choose *More info*, then *Run anyway*. Allow access to private networks when the firewall asks, or the phone cannot reach it.
- **macOS**: run `xattr -d com.apple.quarantine guladrop-darwin-*` and `chmod +x guladrop-darwin-*` in the download folder.
- **Linux**: run `chmod +x guladrop-linux-*` in the download folder.

`SHA256SUMS` on the release page lets you check the download.

**Docker**:

```bash
docker run -p 8080:8080 ghcr.io/yunnie-pin/guladrop
```

Then:

1. On the computer, open `http://<its IP address>:8080`. The program prints this address when it starts. `localhost` does not work here, because the phone could not open it.
2. Scan the QR code with the phone camera.
3. Choose files on either device, and accept them on the other.

Port 8080 taken? Run `guladrop -addr :9000`, or use `-p 9000:8080` with Docker.

## How it works

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/flow-light.svg">
  <img src="docs/flow-dark.svg" width="100%" alt="The server only passes sealed pairing messages between laptop and phone; files and text go directly between them">
</picture>

1. The first device creates a random 128-bit secret and puts it in the QR code. It sits in the URL fragment, which browsers never send to the server.
2. Both devices derive a room ID and an encryption key from the secret. The server only learns the room ID.
3. The server passes the connection details between the devices, encrypted with XChaCha20-Poly1305, so it cannot read or change them.
4. Files and text go directly between the browsers over WebRTC, which encrypts them too.

A code works for one pair only. It stops working when either device leaves, or after 10 minutes.

> [!IMPORTANT]
> Whoever scans the code first becomes the other device, so show it only to someone you trust. The server delivers the page itself, so use one you trust as well. [SECURITY.md](SECURITY.md) lists what GulaDrop does and does not protect against.

## Good to know

- **Same network only.** Files go directly between the devices, and there is no relay for networks that block this, such as some guest Wi-Fi.
- **Large files over plain `http://`** may stay in the browser's memory, because browsers only allow disk storage over HTTPS or on `localhost`. GulaDrop warns before you accept more than 500 MB this way.
- **Save before closing the page.** Received files are removed the next time GulaDrop is opened. The page warns about unsaved files, but some phone browsers close it without asking.
- **Folders** can be dropped on the page or chosen with a button on larger screens. Empty folders are left out.
- **Keep the phone's screen on during a transfer.** Over HTTPS, GulaDrop asks the browser to do this. When the browser cannot or will not, which is always the case over plain `http://`, the page asks you to.
- **If the connection drops**, files that already arrived can still be saved. Unfinished ones have to be sent again.
- **iPhone Lockdown Mode** turns WebRTC off, so GulaDrop does not work there.

## Host it

To reach GulaDrop by name, put it behind a reverse proxy with HTTPS that supports WebSocket and keeps the `Host` header. With [Caddy](https://caddyserver.com):

```
drop.example.com {
  reverse_proxy localhost:8080
}
```

The two devices still need to be on the same network as each other.

So that one visitor cannot fill up the server, it keeps at most 1000 codes open at once, and 50 per IP address. A code counts until both devices have connected directly or left. Change this with `-max-rooms` and `-max-rooms-per-address`. Behind a reverse proxy, GulaDrop reads the visitor's address from `X-Forwarded-For`, which Caddy and Traefik set by themselves. With nginx, add `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`, or all visitors share one limit.

## Development

Requires Go 1.26 and Node.js 24 or newer.

```bash
npm --prefix web ci
npm --prefix web run build
go run .
```

While changing the page, keep `go run .` running and start `npm run dev` in `web/`.

| Command                       | Where  | Description                          |
| ----------------------------- | ------ | ------------------------------------ |
| `go test ./...`               | root   | Test the signaling server            |
| `sh scripts/build-release.sh` | root   | Build the program for every platform |
| `npm run lint`                | `web/` | Check the frontend with Biome        |
| `npm run typecheck`           | `web/` | Run the TypeScript compiler          |
| `npm run e2e`                 | `web/` | Transfer real files between browsers |

Before the first `npm run e2e`, run `npx playwright install chromium firefox`. CI runs the same tests in Chromium, Firefox, and WebKit, the engine behind Safari.

<details>
<summary><b>Project structure</b></summary>

```
main.go          Serves the page and the signaling endpoint
page.go          Serves the built page with security and cache headers
hub.go           Pairs two devices in a room, passes their messages, and limits open rooms
client.go        Finds the visitor's address, also behind a reverse proxy
web/
  embed.go       Builds the page into the program
  src/transfer/  Pairing, connection, sending, and receiving; no React
  src/views/     One file per screen
  src/lib/       Language, theme, copying, saving, and sharing
  e2e/           Playwright tests
```

</details>

Pushing a tag such as `v0.1.0` runs the CI tests. If they pass, it publishes the programs as a GitHub release and the image to the GitHub container registry.

Built with Go, React, Tailwind CSS, and [noble](https://paulmillr.com/noble/) cryptography.

## License

[MIT](LICENSE). The licenses of bundled software and the Fredoka font are served with the page under `/licenses/`.
