import type { Page } from "@playwright/test"

// Browsers hide local IP addresses behind mDNS names. WebKit cannot look up the names of another page under
// Playwright and has no option to turn them off, but both pages run on this machine, so loopback reaches them.
export async function bypassMdns(page: Page): Promise<void> {
  await page.addInitScript(() => {
    if (!globalThis.RTCPeerConnection) return
    const toLoopback = (text = "") => text.replace(/[\w-]+\.local\b/g, "127.0.0.1")

    globalThis.RTCPeerConnection = class extends RTCPeerConnection {
      override setRemoteDescription(description: RTCSessionDescriptionInit) {
        return super.setRemoteDescription({ type: description.type, sdp: toLoopback(description.sdp) })
      }

      override addIceCandidate(init?: RTCIceCandidateInit | null) {
        return super.addIceCandidate(init && { ...init, candidate: toLoopback(init.candidate) })
      }
    }
  })
}
