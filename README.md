# GulaDrop

Send files between two devices on the same Wi-Fi, straight from browser to browser. No account, and files never pass through the server.

Once connected, both devices can send files and text, even at the same time. The interface is in Indonesian and English, with light and dark modes.

## Run it

GulaDrop is one program with the page built in. Start it on a computer in your network:

| Way     | Command                                                    |
| ------- | ---------------------------------------------------------- |
| Program | Download it from the [releases](https://github.com/Yunnie-pin/GulaDrop/releases) and run it |
| Docker  | `docker run -p 8080:8080 ghcr.io/yunnie-pin/guladrop`      |
| Source  | See [Development](#development)                            |

Open `http://<your computer's IP>:8080`, not `localhost`, so the QR code works on the other device. The program prints this address when it starts; in Docker it can only see the container's address. Scan the code, choose files, then accept them on the other device.

Use `-addr` to listen elsewhere, such as `guladrop -addr :9000`.

### On the internet

Put GulaDrop behind a reverse proxy with HTTPS that supports WebSocket and keeps the `Host` header. With [Caddy](https://caddyserver.com):

```
drop.example.com {
  reverse_proxy localhost:8080
}
```

Both devices still need to be on the same network, because files go directly between them.

## How it works

1. The first device creates a random 128-bit secret and shows it as a QR code. The secret sits in the URL fragment, which browsers never send to the server.
2. Both devices derive a room ID and an encryption key from the secret. The server only learns the room ID.
3. The Go server passes the connection details between the two devices over WebSocket. They are encrypted with XChaCha20-Poly1305, so the server cannot read or change them.
4. The file goes directly between the browsers over a WebRTC data channel, and the receiver checks its SHA-256 hash.

Nothing is sent until the receiver accepts, and either side can cancel midway.

A link works for one pair only. It stops working when either device leaves, or after 10 minutes.

Anyone who sees the QR code before the other device scans it can take its place, so show it only to the person you trust. The server also has to deliver the page itself honestly: use a server you trust, over HTTPS when it is on the internet.

If the connection drops, files that already arrived can still be saved.

## Large files

Over HTTPS or on `localhost`, received files are written to the browser's private storage on disk, so memory use stays low. They are removed the next time GulaDrop is opened after the tab closes, so save them first.

Over plain `http://`, browsers turn that storage off and received files may stay in memory. The page warns before accepting more than 500 MB.

## Browsers

The tests transfer files in Chromium and Firefox, and between the two. CI also runs them in WebKit, the engine behind Safari. Lockdown Mode on iPhone turns WebRTC off, so GulaDrop does not work there.

## Development

Requires Go 1.26 and Node.js 24 or newer. Build and run everything:

```bash
npm --prefix web ci
npm --prefix web run build
go run .
```

While changing the page, run `go run .` in the root and `npm run dev` in `web/`.

| Command                       | Description                                 |
| ----------------------------- | ------------------------------------------- |
| `go test ./...`               | Test the signaling server                   |
| `npm run lint`                | Check the frontend with Biome               |
| `npm run typecheck`           | Run the TypeScript compiler                 |
| `npm run e2e`                 | Transfer real files between browsers        |
| `sh scripts/build-release.sh` | Build the program for every platform        |

The `npm` commands run in `web/`. Before the first `npm run e2e`, run `npx playwright install chromium firefox`.

Pushing a tag such as `v0.1.0` publishes the programs as a GitHub release and the image to the GitHub container registry.

The frontend uses React and Tailwind CSS. The transfer code in `web/src/transfer` does not depend on either.

The Fredoka font is bundled under the SIL Open Font License.
