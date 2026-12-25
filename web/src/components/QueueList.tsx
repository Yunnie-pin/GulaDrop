import { ArrowUp, X } from "lucide-react"
import { useMemo } from "react"
import { useFormatSize, useMessages } from "../lib/i18n"
import { groupItems } from "../transfer/items"
import type { Session, SessionState } from "../transfer/session"
import { Button } from "./Button"
import { ItemIcon } from "./ItemIcon"
import { Row } from "./Row"

type QueueListProps = Pick<SessionState, "queue"> & { session: Session; waiting: boolean }

export function QueueList({ queue, session, waiting }: QueueListProps) {
  const t = useMessages()
  const formatSize = useFormatSize()
  const items = useMemo(() => groupItems(queue), [queue])

  return (
    <section className="flex min-w-0 flex-col gap-3 max-md:order-1">
      <h2 className="text-[21px] font-semibold md:text-2xl">{t.next}</h2>
      <ul className="flex flex-col gap-3">
        {items.map(({ id, name, isFolder, files, size }) => (
          <Row
            key={id}
            lead={<ItemIcon name={name} isFolder={isFolder} />}
            title={name}
            detail={isFolder ? t.folder(files.length, formatSize(size)) : formatSize(size)}
          >
            <button
              type="button"
              aria-label={t.removeQueued(name)}
              className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full"
              onClick={() => session.removeQueued(id)}
            >
              <X aria-hidden="true" className="size-5" strokeWidth={2.2} />
            </button>
          </Row>
        ))}
      </ul>
      <p className="text-[17px] leading-snug">{waiting ? t.nextWaits : t.nextStopped}</p>
      {!waiting && (
        <Button icon={ArrowUp} compact className="self-start" onClick={session.sendQueued}>
          {t.sendQueued}
        </Button>
      )}
    </section>
  )
}
