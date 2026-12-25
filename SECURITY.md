# Security

Please report vulnerabilities through [GitHub's private form](https://github.com/Yunnie-pin/GulaDrop/security/advisories/new), not in a public issue. Include the steps to reproduce the problem and what an attacker could do with it.

Only the latest release receives fixes.

## What GulaDrop protects

- The server, and anyone watching its traffic, cannot read or change the pairing messages. They are encrypted with a key that exists only in the QR code.
- Files and text go directly between the two browsers, encrypted by WebRTC.
- Damaged files are rejected by their SHA-256 hash.

## What it does not protect against

- **Someone else scanning the code first.** Whoever opens the link first becomes the other device.
- **A dishonest server.** The server delivers the page, so it could deliver a changed one. The same goes for anyone who can alter plain `http://` traffic on your network. Use a server you trust, over HTTPS when you do not trust the network.
- **Harmful files.** GulaDrop does not scan what you receive.
