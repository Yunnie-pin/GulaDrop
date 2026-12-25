import { Check } from "lucide-react"
import { memo, useMemo } from "react"
import { useFormatSize, useMessages } from "../lib/i18n"
import { groupItems } from "../transfer/items"
import type { Device } from "../transfer/protocol"
import type { SessionState } from "../transfer/session"
import { ItemIcon } from "./ItemIcon"
import { Row } from "./Row"

type SendingRowProps = {
  name: string
  isFolder: boolean
  size: number
  bytes: number
  verified: boolean
  peer: Device | undefined
}

// Progress arrives many times a second, and only the row of the current item changes.
const SendingRow = memo(function SendingRow({ name, isFolder, size, bytes, verified, peer }: SendingRowProps) {
  const t = useMessages()
  const formatSize = useFormatSize()
  const total = formatSize(size)
  const active = bytes > 0 && !verified
  const status = verified ? t.intactAt(peer) : t.waitingTurn
  return (
    <Row
      lead={<ItemIcon name={name} isFolder={isFolder} />}
      title={name}
      detail={active ? t.ofTotal(formatSize(bytes), total) : `${total}, ${status}`}
      fraction={active ? bytes / size : undefined}
    >
      {verified && <Check aria-hidden="true" className="size-6.5 shrink-0" strokeWidth={2.2} />}
    </Row>
  )
})

type SendingListProps = { sending: NonNullable<SessionState["sending"]>; peer: Device | undefined }

export function SendingList({ sending, peer }: SendingListProps) {
  const t = useMessages()
  const { files, bytes, verified, skipped } = sending
  const items = useMemo(() => {
    let [filesBefore, bytesBefore] = [0, 0]
    return groupItems(files).map((item) => {
      const placed = { ...item, bytesBefore, filesUntil: filesBefore + item.files.length }
      filesBefore = placed.filesUntil
      bytesBefore += item.size
      return placed
    })
  }, [files])

  return (
    <section className="flex min-w-0 flex-col gap-3">
      <h2 className="text-[21px] font-semibold md:text-2xl">{t.sendingNow}</h2>
      <ul className="flex flex-col gap-3">
        {items.map(({ id, name, isFolder, size, bytesBefore, filesUntil }) => (
          <SendingRow
            key={id}
            name={name}
            isFolder={isFolder}
            size={size}
            bytes={Math.min(size, Math.max(0, bytes - bytesBefore))}
            verified={verified >= filesUntil}
            peer={peer}
          />
        ))}
      </ul>
      {skipped > 0 && <p className="text-[17px] leading-snug">{t.skipped(skipped)}</p>}
    </section>
  )
}
