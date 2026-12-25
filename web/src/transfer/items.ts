import { type FileInfo, totalSize } from "./protocol"

// What a person picks and sees as one thing: a single file, or a folder with everything in it.
export type Item<File extends FileInfo = FileInfo> = {
  id: number
  name: string
  isFolder: boolean
  files: readonly File[]
  size: number
}

export function groupItems<File extends FileInfo>(files: readonly File[]): Item<File>[] {
  const groups = new Map<number, File[]>()
  for (const file of files) {
    const group = groups.get(file.item)
    if (group) group.push(file)
    else groups.set(file.item, [file])
  }
  return [...groups].map(([id, files]) => {
    const [first] = files
    const isFolder = Boolean(first?.folder)
    const name = (isFolder ? first?.folder.split("/")[0] : first?.name) ?? ""
    return { id, name, isFolder, files, size: totalSize(files) }
  })
}
