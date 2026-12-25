import type { PickedFile } from "../transfer/protocol"

// Every inner list is one item: a single file, or all files of one folder.
export type Picked = PickedFile[][]

export const pickedFiles = (files: readonly File[]): Picked => files.map((file) => [{ file, folder: "" }])

export function pickedFolder(files: readonly File[]): Picked {
  const inside = files.map((file) => ({
    file,
    folder: file.webkitRelativePath.slice(0, file.webkitRelativePath.lastIndexOf("/")),
  }))
  return inside.length > 0 ? [inside] : []
}

const readFile = (entry: FileSystemFileEntry) =>
  new Promise<File>((resolve, reject) => {
    entry.file(resolve, reject)
  })

async function readFolder(folder: FileSystemDirectoryEntry, path: string): Promise<PickedFile[]> {
  const reader = folder.createReader()
  const picked: PickedFile[] = []
  while (true) {
    // Browsers hand out long folders in parts, and an empty part marks the end.
    const entries = await new Promise<FileSystemEntry[]>((resolve, reject) => {
      reader.readEntries(resolve, reject)
    })
    if (entries.length === 0) return picked
    for (const entry of entries) {
      if (entry.isDirectory)
        for (const file of await readFolder(entry as FileSystemDirectoryEntry, `${path}/${entry.name}`))
          picked.push(file)
      else picked.push({ file: await readFile(entry as FileSystemFileEntry), folder: path })
    }
  }
}

// The browser empties a drop as soon as its event is over, so everything is taken out before the first wait.
export async function readDrop({ items }: DataTransfer): Promise<{ picked: Picked; unreadable: boolean }> {
  const dropped = [...items]
    .filter(({ kind }) => kind === "file")
    .map((item) => ({ entry: item.webkitGetAsEntry(), file: item.getAsFile() }))
  const picked: Picked = []
  let unreadable = false
  for (const { entry, file } of dropped) {
    if (!entry?.isDirectory) {
      if (file) picked.push([{ file, folder: "" }])
      continue
    }
    // A folder that can only be read in part is left out, because the gap would be easy to miss.
    const files = await readFolder(entry as FileSystemDirectoryEntry, entry.name).catch(() => [])
    if (files.length > 0) picked.push(files)
    else unreadable = true
  }
  return { picked, unreadable }
}
