import type { IHasher } from "hash-wasm"
import { DropError, toDropError } from "./errors"
import { type Control, type FileInfo, MEGABYTE, sendControl, totalSize } from "./protocol"
import type { Sink, Storage, StoredFile } from "./storage"

type ReceiveHandlers = {
  onOffer: (files: readonly FileInfo[]) => void
  onProgress: (bytes: number) => void
  onFile: (file: FileInfo, stored: StoredFile, crc32: number) => void
  onDone: () => void
  onStop: (error: DropError) => void
}

export type Receiver = {
  accept: (skipped: readonly number[]) => void
  decline: () => void
  cancel: () => void
}

type Batch = {
  id: number
  files: readonly FileInfo[]
  offered: boolean
  total: number
  index: number
  accepted: boolean
  sink: Sink | undefined
  fileBytes: number
  savedBytes: number
  reportedBytes: number
}

export function createReceiver(
  channel: RTCDataChannel,
  storage: Storage,
  { sha256, crc32 }: { sha256: IHasher; crc32: IHasher },
  handlers: ReceiveHandlers,
): Receiver {
  let current: Batch | undefined
  let queue = Promise.resolve()

  const stop = (batch: Batch, error: DropError, tellPeer: boolean) => {
    if (batch !== current) return
    current = undefined
    if (tellPeer) sendControl(channel, { id: batch.id, type: "cancel" })
    queue = queue.then(() => batch.sink?.abort()).catch(() => {})
    handlers.onStop(error)
  }

  const enqueue = (batch: Batch, work: () => Promise<void>) => {
    queue = queue
      .then(async () => {
        if (batch === current) await work()
      })
      .catch((error: unknown) => stop(batch, toDropError(error), true))
  }

  const openFile = async (batch: Batch) => {
    sha256.init()
    crc32.init()
    batch.fileBytes = 0
    batch.sink = await storage.createSink()
  }

  const save = async (batch: Batch, data: ArrayBuffer) => {
    batch.fileBytes += data.byteLength
    if (batch.fileBytes > (batch.files[batch.index]?.size ?? 0)) throw new DropError("damaged")
    const bytes = new Uint8Array(data)
    sha256.update(bytes)
    crc32.update(bytes)
    await batch.sink?.write(data)
    batch.savedBytes += data.byteLength
    if (batch !== current) return
    if (batch.savedBytes - batch.reportedBytes < MEGABYTE && batch.savedBytes < batch.total) return
    batch.reportedBytes = batch.savedBytes
    sendControl(channel, { id: batch.id, type: "received", bytes: batch.savedBytes })
    handlers.onProgress(batch.savedBytes)
  }

  const finishFile = async (batch: Batch, expected: string) => {
    const file = batch.files[batch.index]
    if (!file || !batch.sink) return
    const verified = batch.fileBytes === file.size && sha256.digest() === expected
    if (!verified) {
      sendControl(channel, { id: batch.id, type: "result", verified })
      stop(batch, new DropError("damaged"), false)
      return
    }
    const stored = await batch.sink.close()
    batch.sink = undefined
    if (batch !== current) return
    sendControl(channel, { id: batch.id, type: "result", verified })
    handlers.onFile(file, stored, Number.parseInt(crc32.digest(), 16))
    batch.index += 1
    if (batch.index < batch.files.length) {
      await openFile(batch)
      return
    }
    current = undefined
    handlers.onDone()
  }

  const handle = (control: Control) => {
    if (!("id" in control)) return
    if (control.type === "offer") {
      const { id, files, last } = control
      if (current && (current.id !== id || current.offered)) return
      current = {
        id,
        files: [...(current?.files ?? []), ...files],
        offered: last,
        total: 0,
        index: 0,
        accepted: false,
        sink: undefined,
        fileBytes: 0,
        savedBytes: 0,
        reportedBytes: 0,
      }
      if (last) handlers.onOffer(current.files)
      return
    }
    const batch = current
    if (batch?.id !== control.id) return
    if (control.type === "cancel") stop(batch, new DropError("peer-canceled"), false)
    else if (control.type === "end") enqueue(batch, () => finishFile(batch, control.sha256))
  }

  channel.addEventListener("message", ({ data }: MessageEvent<string | ArrayBuffer>) => {
    if (typeof data === "string") {
      handle(JSON.parse(data) as Control)
      return
    }
    const batch = current
    if (batch?.accepted) enqueue(batch, () => save(batch, data))
  })
  channel.addEventListener("close", () => {
    if (current) stop(current, new DropError("peer-left"), false)
  })

  return {
    accept: (skipped) => {
      const batch = current
      if (!batch?.offered || batch.accepted) return
      batch.files = batch.files.filter(({ item }) => !skipped.includes(item))
      batch.total = totalSize(batch.files)
      batch.accepted = true
      enqueue(batch, () => openFile(batch))
      sendControl(channel, { id: batch.id, type: "accept", skipped: [...skipped] })
    },
    decline: () => {
      if (!current || current.accepted) return
      sendControl(channel, { id: current.id, type: "decline" })
      current = undefined
    },
    cancel: () => {
      if (current) stop(current, new DropError("canceled"), true)
    },
  }
}
