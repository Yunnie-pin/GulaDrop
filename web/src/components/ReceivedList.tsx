import { Download, FolderDown, Trash2 } from "lucide-react"
import { useState } from "react"
import { download } from "../lib/download"
import { useFormatSize, useMessages } from "../lib/i18n"
import { createZip } from "../lib/zip"
import type { ReceivedFile, ReceivedItem, Session, SessionState } from "../transfer/session"
import { Button, ButtonLink } from "./Button"
import { CopyButton } from "./CopyButton"
import { Row } from "./Row"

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
  return (
    <Row title={file.name} detail={`${formatSize(file.size)}, ${t.intact}`}>
      <ButtonLink
        variant="primary"
        icon={Download}
        compact
        href={file.url}
        download={file.name}
        onClick={() => session.markSaved([file.id])}
        aria-label={t.saveFile(file.name)}
      >
        {t.save}
      </ButtonLink>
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
