import { Download, FolderDown, Share, Trash2 } from "lucide-react"
import { useMemo, useState } from "react"
import { download } from "../lib/download"
import { useFormatSize, useMessages } from "../lib/i18n"
import { canShare, share } from "../lib/share"
import { createZip } from "../lib/zip"
import { groupItems, type Item } from "../transfer/items"
import { type ReceivedFile, type ReceivedItem, type Session, type SessionState, thisDevice } from "../transfer/session"
import { Button, ButtonLink } from "./Button"
import { CopyButton } from "./CopyButton"
import { ItemIcon } from "./ItemIcon"
import { Row } from "./Row"
import { Thumbnail } from "./Thumbnail"

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="-mx-1.5 grid size-11 shrink-0 cursor-pointer place-items-center rounded-full"
    >
      <Trash2 aria-hidden="true" className="size-5" strokeWidth={2.2} />
    </button>
  )
}

type RemoveRowProps = { name: string; saved: boolean; onKeep: () => void; onRemove: () => void }

function RemoveRow({ name, saved, onKeep, onRemove }: RemoveRowProps) {
  const t = useMessages()
  return (
    <Row title={name} detail={saved ? t.removeSaved : t.removeUnsaved}>
      <Button compact onClick={onKeep}>
        {t.keep}
      </Button>
      <Button compact variant="primary" onClick={onRemove}>
        {t.remove}
      </Button>
    </Row>
  )
}

function FileRow({ file, session }: { file: ReceivedFile; session: Session }) {
  const t = useMessages()
  const formatSize = useFormatSize()
  const [removing, setRemoving] = useState(false)
  const [refused, setRefused] = useState(false)
  const onPhone = thisDevice() === "phone"
  // On a phone this menu is the way to the photo library and other apps.
  const shareable = useMemo(() => onPhone && canShare(file), [onPhone, file])

  const shareFile = async () => {
    const result = await share(file)
    if (result === "shared") session.markSaved([file.id])
    if (result === "refused") setRefused(true)
  }

  if (removing)
    return (
      <RemoveRow
        name={file.name}
        saved={file.saved}
        onKeep={() => setRemoving(false)}
        onRemove={() => session.remove([file.id])}
      />
    )
  const buttons = (
    <>
      {shareable && !refused && (
        <Button icon={Share} compact onClick={shareFile} aria-label={t.shareFile(file.name)}>
          {t.share}
        </Button>
      )}
      <ButtonLink
        variant={file.saved ? "plain" : "primary"}
        icon={Download}
        compact
        href={file.url}
        download={file.name}
        onClick={() => session.markSaved([file.id])}
        aria-label={t.saveFile(file.name)}
      >
        {t.save}
      </ButtonLink>
    </>
  )
  return (
    <Row
      title={file.name}
      detail={refused && !file.saved ? t.shareRefused : `${formatSize(file.size)}, ${file.saved ? t.saved : t.intact}`}
      lead={<Thumbnail file={file} />}
      below={onPhone && buttons}
    >
      {!onPhone && buttons}
      <RemoveButton label={t.removeFile(file.name)} onClick={() => setRemoving(true)} />
    </Row>
  )
}

const isFile = (item: ReceivedItem) => item.type === "file"

// The newest file is listed first, but the first to arrive keeps its name when names repeat.
function saveZip(session: Session, files: readonly ReceivedFile[], name: string) {
  download(createZip(files.toReversed()), `${name}.zip`)
  session.markSaved(files.map(({ id }) => id))
}

type FolderRowProps = { folder: Item<ReceivedFile>; expected: number; session: Session }

function FolderRow({ folder: { name, files, size }, expected, session }: FolderRowProps) {
  const t = useMessages()
  const formatSize = useFormatSize()
  const [removing, setRemoving] = useState(false)
  const arriving = files.length < expected
  const saved = files.every((file) => file.saved)

  if (removing)
    return (
      <RemoveRow
        name={name}
        saved={saved}
        onKeep={() => setRemoving(false)}
        onRemove={() => session.remove(files.map(({ id }) => id))}
      />
    )
  const onPhone = thisDevice() === "phone"
  const button = (
    <Button
      variant={saved ? "plain" : "primary"}
      icon={Download}
      compact
      disabled={arriving}
      onClick={() => saveZip(session, files, name)}
      aria-label={t.saveFile(name)}
    >
      {t.saveFolder}
    </Button>
  )
  const status = arriving ? t.arrived(files.length, expected) : saved ? t.saved : t.intact
  return (
    <Row
      title={name}
      detail={`${t.folder(files.length, formatSize(size))}, ${status}`}
      lead={<ItemIcon name={name} isFolder />}
      below={onPhone && button}
    >
      {!onPhone && button}
      {!arriving && <RemoveButton label={t.removeFile(name)} onClick={() => setRemoving(true)} />}
    </Row>
  )
}

// Shows a folder as one entry, where its newest file would be.
function toEntries(received: readonly ReceivedItem[]) {
  const folders = new Map(
    groupItems(received.filter(isFile))
      .filter(({ isFolder }) => isFolder)
      .map((folder) => [folder.id, folder]),
  )
  return received.flatMap((item): (ReceivedItem | Item<ReceivedFile>)[] => {
    const folder = item.type === "file" ? folders.get(item.item) : undefined
    if (!folder) return [item]
    return folder.files[0] === item ? [folder] : []
  })
}

type ReceivedListProps = Pick<SessionState, "received" | "receiving" | "peer"> & { session: Session }

export function ReceivedList({ received, receiving, peer, session }: ReceivedListProps) {
  const t = useMessages()
  const files = received.filter(isFile)
  const entries = useMemo(() => toEntries(received), [received])
  const canSaveAll = entries.filter((entry) => "files" in entry || entry.type === "file").length > 1
  const expected = (item: number) => receiving?.files.filter((file) => file.item === item).length ?? 0

  return (
    <section className="flex min-w-0 flex-col gap-3 md:flex-1">
      <div className="flex min-h-11.5 flex-wrap items-center justify-between gap-3">
        <h2 className="text-[21px] font-semibold md:text-2xl">{t.fromPeer(peer)}</h2>
        {canSaveAll && (
          <Button icon={FolderDown} compact onClick={() => saveZip(session, files, "GulaDrop")}>
            {t.saveAll}
          </Button>
        )}
      </div>
      {received.length === 0 && <p className="text-[17px] leading-snug">{t.empty}</p>}
      <ul className="flex flex-col gap-3">
        {entries.map((item) =>
          "files" in item ? (
            <FolderRow key={`folder ${item.id}`} folder={item} expected={expected(item.id)} session={session} />
          ) : item.type === "text" ? (
            <Row key={item.id} title={item.text} detail={t.text} multiline>
              <CopyButton text={item.text} label={t.copy} compact />
              <RemoveButton label={t.removeText} onClick={() => session.remove([item.id])} />
            </Row>
          ) : (
            <FileRow key={item.id} file={item} session={session} />
          ),
        )}
      </ul>
    </section>
  )
}
