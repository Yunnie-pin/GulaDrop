import { createSHA256 } from "hash-wasm"
import { DropError, type DropErrorCode } from "./errors"
import { type Control, MEGABYTE, sendControl } from "./protocol"

const CHUNK_BYTES = 64 * 1024
const HIGH_WATER_BYTES = 4 * MEGABYTE
const UNSAVED_LIMIT_BYTES = 16 * MEGABYTE

type SendHandlers = {
  onAccepted: () => void
  onProgress: (bytes: number) => void
}

export async function sendFiles(
  channel: RTCDataChannel,
  id: number,
  files: readonly File[],
  { onAccepted, onProgress }: SendHandlers,
  signal: AbortSignal,
): Promise<void> {
  const listeners = new AbortController()
  let accepted = false
  let sent = 0
  let saved = 0
  let verifiedFiles = 0
  let stopped: DropError | undefined
  let peerKnows = false
  let wake = () => {}

  const stop = (code: DropErrorCode, fromPeer: boolean) => {
    stopped ??= new DropError(code)
    peerKnows ||= fromPeer
  }

  const until = async (ready: () => boolean) => {
    while (true) {
      if (stopped) throw stopped
      if (ready()) return
      await new Promise<void>((resolve) => {
        wake = resolve
      })
    }
  }

  const handle = (control: Control) => {
    if (!("id" in control) || control.id !== id) return
    switch (control.type) {
      case "accept":
        accepted = true
        break
      case "decline":
        stop("declined", true)
        break
      case "received":
        saved = control.bytes
        onProgress(saved)
        break
      case "result":
        if (control.verified) verifiedFiles += 1
        else stop("damaged", true)
        break
      case "cancel":
        stop("peer-canceled", true)
        break
    }
  }

  const listen = (target: EventTarget, type: string, listener: (event: Event) => void) =>
    target.addEventListener(
      type,
      (event) => {
        listener(event)
        wake()
      },
      { signal: listeners.signal },
    )

  channel.bufferedAmountLowThreshold = MEGABYTE
  listen(channel, "message", (event) => {
    const { data } = event as MessageEvent<string | ArrayBuffer>
    if (typeof data === "string") handle(JSON.parse(data) as Control)
  })
  listen(channel, "bufferedamountlow", () => {})
  listen(channel, "close", () => stop("peer-left", true))
  listen(signal, "abort", () => stop("canceled", false))

  try {
    const hash = await createSHA256()
    sendControl(channel, { id, type: "offer", files: files.map(({ name, size }) => ({ name, size })) })
    await until(() => accepted)
    onAccepted()

    for (const file of files) {
      hash.init()
      for (let offset = 0; offset < file.size; offset += MEGABYTE) {
        const block = new Uint8Array(await file.slice(offset, offset + MEGABYTE).arrayBuffer())
        hash.update(block)
        for (let start = 0; start < block.length; start += CHUNK_BYTES) {
          await until(() => channel.bufferedAmount <= HIGH_WATER_BYTES && sent - saved <= UNSAVED_LIMIT_BYTES)
          const chunk = block.subarray(start, start + CHUNK_BYTES)
          channel.send(chunk)
          sent += chunk.length
        }
      }
      sendControl(channel, { id, type: "end", sha256: hash.digest() })
    }
    // Waiting here instead of after each file saves a round trip per file.
    await until(() => verifiedFiles === files.length)
  } catch (error) {
    if (!peerKnows) sendControl(channel, { id, type: "cancel" })
    throw error
  } finally {
    listeners.abort()
  }
}
