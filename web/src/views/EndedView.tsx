import { Plus, RotateCw } from "lucide-react"
import { useState } from "react"
import { ButtonLink } from "../components/Button"
import { Cube } from "../components/Cube"
import { Note } from "../components/Note"
import { ReceivedList } from "../components/ReceivedList"
import { Title } from "../components/Title"
import { useMessages } from "../lib/i18n"
import type { DropErrorCode } from "../transfer/errors"
import { countUnsaved, type Session, type SessionState } from "../transfer/session"

type EndedViewProps = { session: Session; state: SessionState; code: DropErrorCode; wasConnected: boolean }

export function EndedView({ session, state, code, wasConnected }: EndedViewProps) {
  const t = useMessages()
  const { title, detail } = t.errors[code]
  const [warned, setWarned] = useState(false)
  const hasFiles = state.received.length > 0
  const unsaved = countUnsaved(state)
  const confirming = warned && unsaved > 0

  return (
    <div className={`mx-auto flex w-full max-w-150 flex-1 flex-col gap-5 ${hasFiles ? "" : "justify-center"}`}>
      <Cube fill={0} className="w-30" />
      <Title>{title}</Title>
      <p className="text-lg leading-snug">{hasFiles ? t.unfinished : detail}</p>
      {hasFiles && <ReceivedList received={state.received} receiving={undefined} peer={state.peer} session={session} />}
      <div role="alert" className="empty:hidden">
        {confirming && <Note>{t.unsaved(unsaved)}</Note>}
      </div>
      <ButtonLink
        variant="primary"
        icon={wasConnected ? RotateCw : Plus}
        href="/"
        className="max-md:mt-auto md:self-start"
        onClick={(event) => {
          // With these keys the link opens elsewhere, and this page keeps its files.
          if (unsaved === 0 || event.ctrlKey || event.metaKey || event.shiftKey) return
          if (confirming) {
            session.allowLeaving()
          } else {
            event.preventDefault()
            setWarned(true)
          }
        }}
      >
        {confirming ? t.discard : wasConnected ? t.reconnect : t.newCode}
      </ButtonLink>
    </div>
  )
}
