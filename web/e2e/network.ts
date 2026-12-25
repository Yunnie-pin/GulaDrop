import { networkInterfaces } from "node:os"
import type { Page } from "@playwright/test"

const localAddresses = () =>
  Object.values(networkInterfaces())
    .flatMap((addresses) => addresses ?? [])
    .filter(({ family, internal }) => family === "IPv4" && !internal)
    .map(({ address }) => address)

// Browsers hide local IP addresses behind mDNS names, which CI machines may be unable to look up.
// Both pages run on this machine, so its own addresses can stand in for the names.
export async function bypassMdns(page: Page): Promise<void> {
  await page.addInitScript((addresses) => {
    const { RTCPeerConnection } = globalThis
    if (!RTCPeerConnection) return
    const add: (this: RTCPeerConnection, init?: RTCIceCandidateInit | null) => Promise<void> =
      RTCPeerConnection.prototype.addIceCandidate
    RTCPeerConnection.prototype.addIceCandidate = async function (
      this: RTCPeerConnection,
      init?: RTCIceCandidateInit | null,
    ) {
      const candidate = init?.candidate ?? ""
      if (!/\S+\.local\b/.test(candidate)) return add.call(this, init)
      for (const address of addresses) {
        await add.call(this, { ...init, candidate: candidate.replace(/\S+\.local\b/, address) })
      }
    }
  }, localAddresses())
}
