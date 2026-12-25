import { useState } from "react"
import { isPicture } from "../lib/media"
import type { ReceivedFile } from "../transfer/session"
import { ItemIcon } from "./ItemIcon"

export function Thumbnail({ file }: { file: ReceivedFile }) {
  // Not every browser can show every kind of picture, such as HEIC from an iPhone.
  const [unreadable, setUnreadable] = useState(false)

  if (!isPicture(file.name) || unreadable) return <ItemIcon name={file.name} />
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
}
