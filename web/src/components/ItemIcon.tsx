import { File, Film, Folder, Image, Music } from "lucide-react"
import { fileType } from "../lib/media"

const icons = { image: Image, video: Film, audio: Music }

export function ItemIcon({ name, isFolder = false }: { name: string; isFolder?: boolean }) {
  const Icon = isFolder ? Folder : (icons[fileType(name).split("/")[0] as keyof typeof icons] ?? File)
  return (
    <span className="grid size-13 shrink-0 place-items-center rounded-2xl bg-page text-ink">
      <Icon aria-hidden="true" className="size-6" strokeWidth={2.2} />
    </span>
  )
}
