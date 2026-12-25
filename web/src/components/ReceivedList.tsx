import { Download } from "lucide-react"
import { useFormatSize, useMessages } from "../lib/i18n"
import type { Session, SessionState } from "../transfer/session"
import { ButtonLink } from "./Button"
import { CopyButton } from "./CopyButton"
import { Row } from "./Row"

type ReceivedListProps = Pick<SessionState, "received" | "peer"> & { onSave: Session["markSaved"] }

export function ReceivedList({ received, peer, onSave }: ReceivedListProps) {
  const t = useMessages()
  const formatSize = useFormatSize()

  return (
    <section className="flex min-w-0 flex-col gap-3 md:flex-1">
      <h2 className="text-[21px] font-semibold md:text-2xl">{t.fromPeer(peer)}</h2>
      {received.length === 0 && <p className="text-[17px] leading-snug">{t.empty}</p>}
      <ul className="flex flex-col gap-3">
        {received.map((item) =>
          item.type === "text" ? (
            <Row key={item.id} title={item.text} detail={t.text} multiline>
              <CopyButton text={item.text} label={t.copy} compact />
            </Row>
          ) : (
            <Row key={item.id} title={item.name} detail={`${formatSize(item.size)}, ${t.intact}`}>
              <ButtonLink
                variant="primary"
                icon={Download}
                compact
                href={item.url}
                download={item.name}
                onClick={() => onSave(item.id)}
                aria-label={t.saveFile(item.name)}
              >
                {t.save}
              </ButtonLink>
            </Row>
          ),
        )}
      </ul>
    </section>
  )
}
