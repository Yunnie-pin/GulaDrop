import { Download, FolderDown, Share, Trash2 } from "lucide-react"
import { useMemo, useState } from "react"
import { download } from "../lib/download"
import { useFormatSize, useMessages } from "../lib/i18n"
import { canShare, share } from "../lib/share"
import { createZip } from "../lib/zip"
import { type ReceivedFile, type ReceivedItem, type Session, type SessionState, thisDevice } from "../transfer/session"
import { Button, ButtonLink } from "./Button"
import { CopyButton } from "./CopyButton"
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
      <Row title={file.name} detail={file.saved ? t.removeSaved : t.removeUnsaved}>
        <Button compact onClick={() => setRemoving(false)}>
          {t.keep}
        </Button>
        <Button compact variant="primary" onClick={() => session.remove(file.id)}>
          {t.remove}
        </Button>
      </Row>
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

type ReceivedListProps = Pick<SessionState, "received" | "peer"> & { session: Session }

export function ReceivedList({ received, peer, session }: ReceivedListProps) {
  const t = useMessages()
  const files = received.filter(isFile)

  const saveAll = () => {
    // The newest file is listed first, but the first to arrive keeps its name when names repeat.
    download(createZip(files.toReversed()), "GulaDrop.zip")
    session.markSaved(files.map(({ id }) => id))
  }

  return (
    <section className="flex min-w-0 flex-col gap-3 md:flex-1">
      <div className="flex min-h-11.5 flex-wrap items-center justify-between gap-3">
        <h2 className="text-[21px] font-semibold md:text-2xl">{t.fromPeer(peer)}</h2>
        {files.length > 1 && (
          <Button icon={FolderDown} compact onClick={saveAll}>
            {t.saveAll}
          </Button>
        )}
      </div>
      {received.length === 0 && <p className="text-[17px] leading-snug">{t.empty}</p>}
      <ul className="flex flex-col gap-3">
        {received.map((item) =>
          item.type === "text" ? (
            <Row key={item.id} title={item.text} detail={t.text} multiline>
              <CopyButton text={item.text} label={t.copy} compact />
              <RemoveButton label={t.removeText} onClick={() => session.remove(item.id)} />
            </Row>
          ) : (
            <FileRow key={item.id} file={item} session={session} />
          ),
        )}
      </ul>
    </section>
  )
}
