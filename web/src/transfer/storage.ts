import { MEGABYTE } from "./protocol"

const DISK_BATCH_BYTES = 2 * MEGABYTE
const MEMORY_BATCH_BYTES = 8 * MEGABYTE
const SESSION_PREFIX = "guladrop-"

export type StoredFile = { blob: Blob; remove: () => Promise<void> }

export type Sink = {
  write: (data: ArrayBuffer) => Promise<void>
  close: () => Promise<StoredFile>
  abort: () => Promise<void>
}

export type Storage = {
  onDisk: boolean
  freeBytes: () => Promise<number | undefined>
  createSink: () => Promise<Sink>
}

function batched(limit: number, flush: (batch: Blob) => Promise<void>) {
  let chunks: ArrayBuffer[] = []
  let bytes = 0
  const drain = async () => {
    if (bytes === 0) return
    const batch = new Blob(chunks)
    chunks = []
    bytes = 0
    await flush(batch)
  }
  return {
    drain,
    add: async (data: ArrayBuffer) => {
      chunks.push(data)
      bytes += data.byteLength
      if (bytes >= limit) await drain()
    },
  }
}

// Browsers can move finished blobs out of the page's memory, unlike the raw chunks.
function createMemorySink(): Sink {
  let parts: Blob[] = []
  const batch = batched(MEMORY_BATCH_BYTES, async (part) => {
    parts.push(part)
  })
  return {
    write: batch.add,
    close: async () => {
      await batch.drain()
      return { blob: new Blob(parts), remove: async () => {} }
    },
    abort: async () => {
      parts = []
    },
  }
}

async function createDiskSink(directory: FileSystemDirectoryHandle, name: string): Promise<Sink> {
  const handle = await directory.getFileHandle(name, { create: true })
  const writable = await handle.createWritable()
  const batch = batched(DISK_BATCH_BYTES, (part) => writable.write(part))
  const remove = () => directory.removeEntry(name)
  return {
    write: batch.add,
    close: async () => {
      await batch.drain()
      await writable.close()
      return { blob: await handle.getFile(), remove }
    },
    abort: async () => {
      await writable.abort()
      await remove()
    },
  }
}

const holdLock = (name: string) =>
  new Promise<void>((resolve) => {
    void navigator.locks.request(name, () => {
      resolve()
      return new Promise(() => {})
    })
  })

// Every open tab holds a lock on its own directory, so a directory without a lock belongs to a closed tab.
async function removeAbandoned(root: FileSystemDirectoryHandle): Promise<void> {
  for await (const name of root.keys()) {
    if (!name.startsWith(SESSION_PREFIX)) continue
    await navigator.locks.request(name, { ifAvailable: true }, async (lock) => {
      if (lock) await root.removeEntry(name, { recursive: true })
    })
  }
}

async function freeBytes(): Promise<number | undefined> {
  const { quota, usage } = await navigator.storage.estimate()
  return quota === undefined || usage === undefined ? undefined : Math.max(0, quota - usage)
}

async function openDisk(): Promise<Storage> {
  const root = await navigator.storage.getDirectory()
  await removeAbandoned(root)
  const session = SESSION_PREFIX + crypto.randomUUID()
  await holdLock(session)
  const directory = await root.getDirectoryHandle(session, { create: true })
  let files = 0
  return {
    onDisk: true,
    freeBytes: () => freeBytes().catch(() => undefined),
    createSink: () => {
      files += 1
      return createDiskSink(directory, String(files))
    },
  }
}

const supportsDisk = () =>
  isSecureContext && "locks" in navigator && "createWritable" in (globalThis.FileSystemFileHandle?.prototype ?? {})

export async function openStorage(): Promise<Storage> {
  const memory: Storage = {
    onDisk: false,
    freeBytes: async () => undefined,
    createSink: async () => createMemorySink(),
  }
  if (!supportsDisk()) return memory
  return openDisk().catch(() => memory)
}
