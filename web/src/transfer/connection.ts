import { DropError, type DropErrorCode, toDropError } from "./errors"
import { createPairing, type Pairing, type Role } from "./pairing"

const CONNECT_TIMEOUT_MS = 15_000

const CLOSE_CODES: Partial<Record<number, DropErrorCode>> = {
  4001: "link-used",
  4002: "link-expired",
  4003: "server-busy",
}

type ServerMessage = { type: "room-opened" } | { type: "peer-joined" } | { type: "peer-left" }

type Signal =
  | { type: "description"; description: RTCSessionDescriptionInit }
  | { type: "candidate"; candidate: RTCIceCandidateInit }

type ConnectOptions = {
  secret: string
  role: Role
  onWaiting: () => void
  onPeer: () => void
  onInterrupted: (interrupted: boolean) => void
}

function signalingUrl(room: string, role: Role): URL {
  const url = new URL("/ws", location.href)
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:"
  url.searchParams.set("room", room)
  url.searchParams.set("role", role)
  return url
}

function openSignal(pairing: Pairing, sealed: ArrayBuffer): Signal {
  try {
    return JSON.parse(pairing.open(new Uint8Array(sealed))) as Signal
  } catch {
    throw new DropError("tampered")
  }
}

export function connect({ secret, role, onWaiting, onPeer, onInterrupted }: ConnectOptions): Promise<RTCDataChannel> {
  return new Promise((resolve, reject) => {
    const pairing = createPairing(secret, role)
    const socket = new WebSocket(signalingUrl(pairing.room, role))
    socket.binaryType = "arraybuffer"
    const peer = new RTCPeerConnection()
    let timer: number | undefined
    let queue = Promise.resolve()
    let settled = false
    const candidates = { local: 0, remote: 0 }

    const fail = (error: DropError) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      socket.close()
      peer.close()
      reject(error)
    }

    const send = (signal: Signal) => {
      if (socket.readyState === WebSocket.OPEN) socket.send(pairing.seal(JSON.stringify(signal)))
    }

    const startTimer = () => {
      if (timer !== undefined) return
      onPeer()
      timer = window.setTimeout(() => {
        console.error(
          `No direct connection: ICE ${peer.iceConnectionState}, ${candidates.local} local and ${candidates.remote} remote candidates`,
        )
        fail(new DropError("no-direct"))
      }, CONNECT_TIMEOUT_MS)
    }

    const sendDescription = async () => {
      await peer.setLocalDescription()
      if (peer.localDescription) send({ type: "description", description: peer.localDescription })
    }

    const attachChannel = (channel: RTCDataChannel) => {
      channel.binaryType = "arraybuffer"
      channel.addEventListener("open", () => {
        settled = true
        clearTimeout(timer)
        socket.close()
        resolve(channel)
      })
    }

    const handleServer = async ({ type }: ServerMessage) => {
      if (type === "peer-left") {
        if (!peer.remoteDescription) fail(new DropError("peer-left"))
      } else if (type === "room-opened") {
        // A fast guest can be announced first.
        if (timer === undefined) onWaiting()
      } else if (role === "host" && timer === undefined) {
        startTimer()
        attachChannel(peer.createDataChannel("files"))
        await sendDescription()
      }
    }

    const handlePeer = async (signal: Signal) => {
      if (signal.type === "candidate") {
        candidates.remote += 1
        await peer.addIceCandidate(signal.candidate)
        return
      }
      startTimer()
      await peer.setRemoteDescription(signal.description)
      if (role === "guest") await sendDescription()
    }

    peer.addEventListener("icecandidate", ({ candidate }) => {
      if (!candidate) return
      candidates.local += 1
      send({ type: "candidate", candidate: candidate.toJSON() })
    })
    if (role === "guest") peer.addEventListener("datachannel", ({ channel }) => attachChannel(channel))
    peer.addEventListener("connectionstatechange", () => {
      if (peer.connectionState === "disconnected") onInterrupted(true)
      if (peer.connectionState === "connected") onInterrupted(false)
      if (peer.connectionState !== "failed") return
      fail(new DropError("no-direct"))
      peer.close()
    })

    window.addEventListener("pagehide", () => peer.close())

    socket.addEventListener("message", ({ data }: MessageEvent<string | ArrayBuffer>) => {
      queue = queue
        .then(async () => {
          if (settled) return
          if (typeof data === "string") await handleServer(JSON.parse(data) as ServerMessage)
          else await handlePeer(openSignal(pairing, data))
        })
        .catch((error: unknown) => fail(toDropError(error)))
    })
    socket.addEventListener("close", ({ code }) => {
      const reason = CLOSE_CODES[code]
      if (reason) fail(new DropError(reason))
      else if (timer === undefined) fail(new DropError("server-lost"))
    })
  })
}
