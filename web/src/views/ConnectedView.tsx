import { Plus, Type, X } from "lucide-react"
import { type DragEvent, useState } from "react"
import { Button, FileButton } from "../components/Button"
import { Note } from "../components/Note"
import { ReceivedList } from "../components/ReceivedList"
import { Status } from "../components/Status"
import { describeOutcome, describeTransfer, transferFraction } from "../lib/describe"
import { useFormatSize, useMessages } from "../lib/i18n"
import { type ActiveTransfer, countUnsaved, type Session, type SessionState, thisDevice } from "../transfer/session"

const hasFiles = ({ dataTransfer }: DragEvent) => dataTransfer.types.includes("Files")

function readDrop({ dataTransfer }: DragEvent) {
  const items = [...dataTransfer.items].filter(({ kind }) => kind === "file")
  const files = items.filter((item) => !item.webkitGetAsEntry()?.isDirectory)
  return {
    files: files.map((item) => item.getAsFile()).filter((file) => file !== null),
    hasFolders: files.length < items.length,
  }
}

type ConnectedViewProps = {
  session: Session
  state: SessionState
  screenMayTurnOff: boolean
  onWrite: () => void
}

export function ConnectedView({ session, state, screenMayTurnOff, onWrite }: ConnectedViewProps) {
  const t = useMessages()
  const formatSize = useFormatSize()
  const [dragging, setDragging] = useState(false)
  const [foldersSkipped, setFoldersSkipped] = useState(false)
  const { sending, receiving, interrupted, outcome, peer } = state

  const status = (kind: "sending" | "receiving", transfer: ActiveTransfer, onCancel: () => void) => {
    const shown = interrupted ? { ...transfer, bytesPerSecond: undefined } : transfer
    const { title, detail } = describeTransfer(t, kind, shown, formatSize)
    const fraction = transferFraction(transfer)
    return (
      <Status
        key={kind}
        title={interrupted ? t.interrupted.title : title}
        detail={interrupted ? `${t.interrupted.detail} ${detail}` : detail}
        fraction={fraction}
        busy
      >
        <Button icon={X} compact onClick={onCancel}>
          {t.cancel}
        </Button>
      </Status>
    )
  }

  const idle = interrupted ? t.interrupted : outcome ? describeOutcome(t, outcome, countUnsaved(state)) : undefined

  const finished = outcome?.type === "sent" || outcome?.type === "received"

  return (
    <>
      {receiving?.accepted && status("receiving", receiving, session.cancelReceiving)}
      {sending && status("sending", sending, session.cancelSending)}
      {!sending && !receiving?.accepted && (
        <Status
          title={idle?.title ?? t.ready}
          detail={idle?.detail ?? t.connectedTo(peer)}
          fraction={finished && !interrupted ? 1 : 0}
        />
      )}
      {interrupted && <Note>{t.interrupted.advice}</Note>}
      {screenMayTurnOff && !interrupted && thisDevice() === "phone" && <Note>{t.keepScreenOn}</Note>}
      <div role="alert" className="empty:hidden">
        {foldersSkipped && <Note>{t.foldersSkipped}</Note>}
      </div>
      <div className="flex flex-1 flex-col gap-6 md:flex-row md:gap-10">
        <section
          aria-label={t.dropHere}
          data-dragging={dragging || undefined}
          className="sticky bottom-0 order-last mt-auto grid grid-cols-2 gap-3 bg-page py-4 data-dragging:bg-card md:static md:order-first md:mt-0 md:flex md:min-h-62 md:min-w-0 md:flex-1 md:flex-wrap md:content-center md:items-center md:justify-center md:rounded-[40px_32px_44px_30px/32px_44px_30px_40px] md:border-4 md:border-dashed md:border-ink md:p-7"
          onDragOver={(event) => {
            if (!hasFiles(event)) return
            event.preventDefault()
            setDragging(true)
          }}
          onDragLeave={({ currentTarget, relatedTarget }) => {
            if (!(relatedTarget instanceof Node && currentTarget.contains(relatedTarget))) setDragging(false)
          }}
          onDrop={(event) => {
            if (!hasFiles(event)) return
            event.preventDefault()
            setDragging(false)
            const { files, hasFolders } = readDrop(event)
            setFoldersSkipped(hasFolders)
            session.sendFiles(files)
          }}
        >
          <h2 className="hidden w-full text-center text-[28px] font-semibold md:block">{t.dropHere}</h2>
          <FileButton
            variant="primary"
            icon={Plus}
            disabled={sending !== undefined}
            onFiles={(files) => {
              setFoldersSkipped(false)
              session.sendFiles(files)
            }}
          >
            {t.pickFiles}
          </FileButton>
          <Button icon={Type} onClick={onWrite}>
            {t.writeText}
          </Button>
        </section>
        <ReceivedList received={state.received} peer={peer} session={session} />
      </div>
    </>
  )
}
