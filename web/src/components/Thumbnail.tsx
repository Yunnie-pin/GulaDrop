import { File, Film, Music } from "lucide-react"
import { useState } from "react"
import { fileType, isPicture } from "../lib/media"
import type { ReceivedFile } from "../transfer/session"

const icons = { video: Film, audio: Music }

export function Thumbnail({ file }: { file: ReceivedFile }) {
  // Not every browser can show every kind of picture, such as HEIC from an iPhone.
  const [unreadable, setUnreadable] = useState(false)

  if (isPicture(file.name) && !unreadable)
    return (
      <img
        src={file.url}
        alt=""
        loading="lazy"
        decoding="async"
        onError={() => setUnreadable(true)}
        className="size-13 shrink-0 rounded-2xl border-3 border-ink object-cover"
      />
    )
  const Icon = icons[fileType(file.name).split("/")[0] as keyof typeof icons] ?? File
  return (
    <span className="grid size-13 shrink-0 place-items-center rounded-2xl bg-page text-ink">
      <Icon aria-hidden="true" className="size-6" strokeWidth={2.2} />
    </span>
  )
}
