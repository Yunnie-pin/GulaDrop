export type ZipEntry = { name: string; blob: Blob; crc32: number }

const MAX_16 = 0xffff
const MAX_32 = 0xffffffff
const UTF8_NAMES = 0x0800
const VERSION = 20
const VERSION_ZIP64 = 45

type Field = [bytes: 2 | 4 | 8, value: number]

function pack(...fields: Field[]): Uint8Array<ArrayBuffer> {
  const packed = new Uint8Array(fields.reduce((total, [bytes]) => total + bytes, 0))
  const view = new DataView(packed.buffer)
  let offset = 0
  for (const [bytes, value] of fields) {
    if (bytes === 2) view.setUint16(offset, value, true)
    else if (bytes === 4) view.setUint32(offset, value, true)
    else view.setBigUint64(offset, BigInt(value), true)
    offset += bytes
  }
  return packed
}

const dosTime = (date: Date): Field[] => [
  [2, (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1)],
  [2, ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()],
]

// Names come from the other device, so they must not reach outside the folder they are unpacked in.
function safeName(name: string): string {
  const safe = name.replace(/[\\/:*?"<>|]/g, "_")
  return /^\.*$/.test(safe) ? `file${safe}` : safe
}

function uniqueName(name: string, taken: Set<string>): string {
  const dot = name.lastIndexOf(".")
  const [stem, extension] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""]
  let unique = name
  for (let count = 2; taken.has(unique.toLowerCase()); count += 1) unique = `${stem} (${count})${extension}`
  taken.add(unique.toLowerCase())
  return unique
}

// Stores files without compressing them, so the archive only points to blobs that are already there.
export function createZip(entries: readonly ZipEntry[], date = new Date()): Blob {
  const encoder = new TextEncoder()
  const taken = new Set<string>()
  const files: BlobPart[] = []
  const directory: Uint8Array<ArrayBuffer>[] = []
  let offset = 0
  let directorySize = 0

  for (const { name, blob, crc32 } of entries) {
    const path = encoder.encode(uniqueName(safeName(name), taken))
    const { size } = blob
    const bigFile = size >= MAX_32
    const bigEntry = bigFile || offset >= MAX_32
    const common = (big: boolean): Field[] => [
      [2, big ? VERSION_ZIP64 : VERSION],
      [2, UTF8_NAMES],
      [2, 0],
      ...dosTime(date),
      [4, crc32],
      [4, big ? MAX_32 : size],
      [4, big ? MAX_32 : size],
      [2, path.length],
    ]
    const localExtra = bigFile ? pack([2, 1], [2, 16], [8, size], [8, size]) : pack()
    const local = pack([4, 0x04034b50], ...common(bigFile), [2, localExtra.length])
    files.push(local, path, localExtra, blob)

    const extra = bigEntry ? pack([2, 1], [2, 24], [8, size], [8, size], [8, offset]) : pack()
    const central = pack(
      [4, 0x02014b50],
      [2, bigEntry ? VERSION_ZIP64 : VERSION],
      ...common(bigEntry),
      [2, extra.length],
      [2, 0],
      [2, 0],
      [2, 0],
      [4, 0],
      [4, bigEntry ? MAX_32 : offset],
    )
    directory.push(central, path, extra)
    directorySize += central.length + path.length + extra.length
    offset += local.length + path.length + localExtra.length + size
  }

  const count = entries.length
  const big = count >= MAX_16 || offset >= MAX_32 || directorySize >= MAX_32
  const zip64End = big
    ? pack(
        [4, 0x06064b50],
        [8, 44],
        [2, VERSION_ZIP64],
        [2, VERSION_ZIP64],
        [4, 0],
        [4, 0],
        [8, count],
        [8, count],
        [8, directorySize],
        [8, offset],
        [4, 0x07064b50],
        [4, 0],
        [8, offset + directorySize],
        [4, 1],
      )
    : pack()
  const end = pack(
    [4, 0x06054b50],
    [2, 0],
    [2, 0],
    [2, big ? MAX_16 : count],
    [2, big ? MAX_16 : count],
    [4, big ? MAX_32 : directorySize],
    [4, big ? MAX_32 : offset],
    [2, 0],
  )
  return new Blob([...files, ...directory, zip64End, end], { type: "application/zip" })
}
