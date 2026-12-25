import { Check } from "lucide-react"
import { Button } from "../components/Button"
import { Cube } from "../components/Cube"
import { Note } from "../components/Note"
import { Row } from "../components/Row"
import { Title } from "../components/Title"
import { useFormatSize, useMessages } from "../lib/i18n"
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
  const size = totalSize(files)

  return (
    <div className="mx-auto flex w-full max-w-150 flex-1 flex-col gap-5 md:justify-center">
      <div className="flex gap-1.5">
        {[...Array(Math.min(files.length, MAX_CUBES)).keys()].map((index) => (
          <Cube key={index} fill={1} className="w-21 min-w-0" />
        ))}
      </div>
      <Title>{t.offer(peer, files.length)}</Title>
      <p className="text-lg">{t.total(formatSize(size))}</p>
      <ul className="flex flex-col gap-3">
        {files.map((file, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: an offer never changes, and file names can repeat
          <Row key={index} title={file.name} detail={formatSize(file.size)} />
        ))}
      </ul>
      {!onDisk && size > MEMORY_WARNING_BYTES && <Note>{t.largeFiles}</Note>}
      <div role="alert" className="empty:hidden">
        {freeBytes !== undefined && <Note>{t.lowSpace(formatSize(freeBytes))}</Note>}
      </div>
      <div className="sticky bottom-0 mt-auto grid grid-cols-[1fr_1.5fr] gap-3 bg-page py-4 md:mt-0">
        <Button onClick={session.decline}>{t.decline}</Button>
        <Button variant="primary" icon={Check} onClick={session.accept}>
          {t.accept}
        </Button>
      </div>
    </div>
  )
}
