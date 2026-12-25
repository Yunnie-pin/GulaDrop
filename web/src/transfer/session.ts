import { createCRC32, createSHA256 } from "hash-wasm"
import { connect } from "./connection"
import { DropError, type DropErrorCode, toDropError } from "./errors"
import { createSecret, type Role, secretFromHash } from "./pairing"
import { type Control, type Device, type FileInfo, MAX_TEXT_LENGTH, sendControl, totalSize } from "./protocol"
import { createRateMeter, type RateMeter } from "./rate"
import { createReceiver, type Receiver } from "./receive"
import { sendFiles } from "./send"
import { openStorage, type StoredFile } from "./storage"

// Slow connections can take a few seconds between two progress reports.
const STALLED_MS = 10_000

// The server closes a room after this time.
export const CODE_LIFETIME_MS = 10 * 60 * 1000

export type Phase =
  | { name: "pairing"; link: string; expiresAt: number }
  | { name: "connecting" }
  | { name: "connected" }
  | { name: "ended"; code: DropErrorCode; wasConnected: boolean }

export type ActiveTransfer = {
  files: readonly FileInfo[]
  accepted: boolean
  bytes: number
  bytesPerSecond?: number | undefined
}

type IncomingTransfer = ActiveTransfer & {
  // Only set when the browser reports less room than the files need.
  freeBytes?: number
}

type TextContent = { type: "text"; text: string }

type FileContent = StoredFile & {
  type: "file"
  name: string
  size: number
  crc32: number
  url: string
  saved: boolean
}

export type ReceivedFile = { id: number } & FileContent

export type ReceivedItem = ReceivedFile | ({ id: number } & TextContent)

export type Outcome =
  | { type: "sent" | "received"; count: number }
  | { type: "text-sending" | "text-sent" | "text-received" }
  | { type: "stopped"; code: DropErrorCode }

export type SessionState = {
  phase: Phase
  interrupted: boolean
  peer: Device | undefined
  sending: ActiveTransfer | undefined
  receiving: IncomingTransfer | undefined
  outcome: Outcome | undefined
  received: readonly ReceivedItem[]
  mayLeave: boolean
  onDisk: boolean
}

export type Session = {
  role: Role
  getState: () => SessionState
  subscribe: (listener: () => void) => () => void
  sendFiles: (files: readonly File[]) => void
  sendText: (text: string) => void
  accept: () => void
  decline: () => void
  cancelSending: () => void
  cancelReceiving: () => void
  markSaved: (ids: readonly number[]) => void
  remove: (id: number) => void
  allowLeaving: () => void
}

export const countUnsaved = ({ received }: Pick<SessionState, "received">) =>
  received.filter((item) => item.type === "file" && !item.saved).length

export const thisDevice = (): Device => (/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) ? "phone" : "laptop")

export function startSession(hash: string): Session {
  const invited = secretFromHash(hash)
  const secret = invited ?? createSecret()
  const role: Role = invited ? "guest" : "host"

  let state: SessionState = {
    phase: { name: "connecting" },
    interrupted: false,
    peer: undefined,
    sending: undefined,
    receiving: undefined,
    outcome: undefined,
    received: [],
    mayLeave: false,
    onDisk: false,
  }
  const listeners = new Set<() => void>()
  let channel: RTCDataChannel | undefined
  let receiver: Receiver | undefined
  let sendingControl: AbortController | undefined
  // Both sides start transfers, so the host counts odd IDs and the guest even ones.
  let nextTransferId = role === "host" ? 1 : 2
  let lastTextId = 0
  let nextReceivedId = 0
  const meters: { sending?: RateMeter; receiving?: RateMeter } = {}
  const stallTimers: { sending?: number; receiving?: number } = {}

  const update = (patch: Partial<SessionState>) => {
    state = { ...state, ...patch }
    for (const listener of listeners) listener()
  }

  const patchTransfer = (key: "sending" | "receiving", patch: Partial<IncomingTransfer>) => {
    const transfer = state[key]
    if (transfer) update({ [key]: { ...transfer, ...patch } })
  }

  const start = (key: "sending" | "receiving") => {
    clearTimeout(stallTimers[key])
    meters[key] = createRateMeter(performance.now())
    patchTransfer(key, { accepted: true })
  }

  const progress = (key: "sending" | "receiving", bytes: number) => {
    clearTimeout(stallTimers[key])
    stallTimers[key] = window.setTimeout(() => patchTransfer(key, { bytesPerSecond: undefined }), STALLED_MS)
    patchTransfer(key, { bytes, bytesPerSecond: meters[key]?.(bytes, performance.now()) })
  }

  const addReceived = (item: TextContent | FileContent) => {
    update({ received: [{ ...item, id: nextReceivedId }, ...state.received] })
    nextReceivedId += 1
  }

  const handle = (opened: RTCDataChannel, control: Control) => {
    if (control.type === "hello") update({ peer: control.device })
    if (control.type === "text") {
      addReceived({ type: "text", text: control.text })
      update({ outcome: { type: "text-received" } })
      sendControl(opened, { type: "text-received", textId: control.textId })
    }
    // Messages arrive in order, so the last text confirms the ones before it. A newer outcome stays on screen.
    if (control.type === "text-received" && control.textId === lastTextId && state.outcome?.type === "text-sending")
      update({ outcome: { type: "text-sent" } })
  }

  const run = async () => {
    if (!("RTCPeerConnection" in globalThis)) throw new DropError("unsupported")
    const [storage, sha256, crc32] = await Promise.all([openStorage(), createSHA256(), createCRC32()])
    update({ onDisk: storage.onDisk })
    const opened = await connect({
      secret,
      role,
      onWaiting: () => {
        const link = new URL(`#${secret}`, location.href).href
        update({ phase: { name: "pairing", link, expiresAt: Date.now() + CODE_LIFETIME_MS } })
      },
      onPeer: () => update({ phase: { name: "connecting" } }),
      onInterrupted: (interrupted) => update({ interrupted }),
    })
    const checkSpace = async (files: readonly FileInfo[]) => {
      const freeBytes = await storage.freeBytes()
      if (freeBytes === undefined || freeBytes >= totalSize(files)) return
      if (state.receiving?.files === files) patchTransfer("receiving", { freeBytes })
    }
    receiver = createReceiver(
      opened,
      storage,
      { sha256, crc32 },
      {
        onOffer: (files) => {
          update({ receiving: { files, accepted: false, bytes: 0 } })
          void checkSpace(files)
        },
        onProgress: (bytes) => progress("receiving", bytes),
        onFile: ({ name, size }, stored, crc32) =>
          addReceived({
            ...stored,
            type: "file",
            name,
            size,
            crc32,
            url: URL.createObjectURL(stored.blob),
            saved: false,
          }),
        onDone: () =>
          update({ receiving: undefined, outcome: { type: "received", count: state.receiving?.files.length ?? 0 } }),
        onStop: ({ code }) => update({ receiving: undefined, outcome: { type: "stopped", code } }),
      },
    )
    opened.addEventListener("message", ({ data }: MessageEvent<string | ArrayBuffer>) => {
      if (typeof data === "string") handle(opened, JSON.parse(data) as Control)
    })
    opened.addEventListener("close", () =>
      update({ phase: { name: "ended", code: "peer-left", wasConnected: true }, interrupted: false }),
    )
    channel = opened
    sendControl(opened, { type: "hello", device: thisDevice() })
    update({ phase: { name: "connected" } })
  }

  const send = async (opened: RTCDataChannel, files: readonly File[]) => {
    const control = new AbortController()
    sendingControl = control
    const id = nextTransferId
    nextTransferId += 2
    update({ sending: { files, accepted: false, bytes: 0 }, outcome: undefined })
    const handlers = {
      onAccepted: () => start("sending"),
      onProgress: (bytes: number) => progress("sending", bytes),
    }
    const outcome = await sendFiles(opened, id, files, handlers, control.signal).then(
      (): Outcome => ({ type: "sent", count: files.length }),
      (error: unknown): Outcome => ({ type: "stopped", code: toDropError(error).code }),
    )
    update({ sending: undefined, outcome })
  }

  run().catch((error: unknown) =>
    update({ phase: { name: "ended", code: toDropError(error).code, wasConnected: false } }),
  )

  return {
    role,
    getState: () => state,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    sendFiles: (files) => {
      if (channel && !state.sending && files.length > 0) void send(channel, files)
    },
    sendText: (text) => {
      if (!channel || text.trim() === "") return
      lastTextId += 1
      update({ outcome: { type: "text-sending" } })
      sendControl(channel, { type: "text", textId: lastTextId, text: text.slice(0, MAX_TEXT_LENGTH) })
    },
    accept: () => {
      start("receiving")
      receiver?.accept()
    },
    decline: () => {
      receiver?.decline()
      update({ receiving: undefined })
    },
    cancelSending: () => sendingControl?.abort(),
    cancelReceiving: () => receiver?.cancel(),
    markSaved: (ids) =>
      update({ received: state.received.map((item) => (ids.includes(item.id) ? { ...item, saved: true } : item)) }),
    remove: (id) => {
      const item = state.received.find((item) => item.id === id)
      update({ received: state.received.filter((other) => other !== item) })
      if (item?.type !== "file") return
      URL.revokeObjectURL(item.url)
      item.remove().catch((error: unknown) => console.error(error))
    },
    allowLeaving: () => update({ mayLeave: true }),
  }
}
