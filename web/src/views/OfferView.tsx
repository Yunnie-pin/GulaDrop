import { Check } from "lucide-react"
import { useMemo, useState } from "react"
import { Button } from "../components/Button"
import { Cube } from "../components/Cube"
import { Note } from "../components/Note"
import { Row } from "../components/Row"
import { Title } from "../components/Title"
import { useFormatSize, useMessages } from "../lib/i18n"
import { groupItems, type Item } from "../transfer/items"
import { type Device, type FileInfo, MEGABYTE, totalSize } from "../transfer/protocol"
import type { Session } from "../transfer/session"

const MEMORY_WARNING_BYTES = 500 * MEGABYTE
const MAX_CUBES = 5

type OfferViewProps = {
  session: Session
  peer: Device | undefined
  files: readonly FileInfo[]
  freeBytes: number | undefined
  onDisk: boolean
}

export function OfferView({ session, peer, files, freeBytes, onDisk }: OfferViewProps) {
  const t = useMessages()
  const formatSize = useFormatSize()
  const [skipped, setSkipped] = useState<readonly number[]>([])
  const items = useMemo(() => groupItems(files), [files])
  const picked = files.filter(({ item }) => !skipped.includes(item))
  const size = totalSize(picked)
  const choosing = items.length > 1

  const describe = ({ isFolder, files, size }: Item) =>
    isFolder ? t.folder(files.length, formatSize(size)) : formatSize(size)
  const toggle = (id: number) =>
    setSkipped(skipped.includes(id) ? skipped.filter((other) => other !== id) : [...skipped, id])
  const summary =
    picked.length === files.length
      ? t.total(formatSize(size))
      : picked.length === 0
        ? t.nonePicked
        : t.picked(picked.length, files.length, formatSize(size))

  return (
    <div className="mx-auto flex w-full max-w-150 flex-1 flex-col gap-5 md:justify-center">
      <div className="flex gap-1.5">
        {[...Array(Math.min(files.length, MAX_CUBES)).keys()].map((index) => (
          <Cube key={index} fill={1} className="w-21 min-w-0" />
        ))}
      </div>
      <Title>{t.offer(peer, files.length)}</Title>
      {choosing && <p className="text-lg">{t.pickOffered}</p>}
      <ul className="flex flex-col gap-3">
        {items.map((item) =>
          choosing ? (
            <li key={item.id}>
              <label className="outline-hand flex cursor-pointer items-center gap-3.5 bg-card px-3.5 py-3">
                <input
                  type="checkbox"
                  checked={!skipped.includes(item.id)}
                  onChange={() => toggle(item.id)}
                  className="size-6.5 shrink-0 cursor-pointer accent-primary"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-lg font-medium">{item.name}</span>
                  <span className="block text-[15px]">{describe(item)}</span>
                </span>
              </label>
            </li>
          ) : (
            <Row key={item.id} title={item.name} detail={describe(item)} />
          ),
        )}
      </ul>
      {!onDisk && size > MEMORY_WARNING_BYTES && <Note>{t.largeFiles}</Note>}
      <div role="alert" className="empty:hidden">
        {freeBytes !== undefined && freeBytes < size && <Note>{t.lowSpace(formatSize(freeBytes))}</Note>}
      </div>
      <div className="sticky bottom-0 mt-auto flex flex-col gap-3 bg-page py-4 md:mt-0">
        <p aria-live="polite" className="text-[17px] font-medium">
          {summary}
        </p>
        <div className="grid grid-cols-[1fr_1.5fr] gap-3">
          <Button onClick={session.decline}>{t.decline}</Button>
          <Button variant="primary" icon={Check} disabled={picked.length === 0} onClick={() => session.accept(skipped)}>
            {picked.length === files.length || picked.length === 0 ? t.accept : t.acceptSome(picked.length)}
          </Button>
        </div>
      </div>
    </div>
  )
}
