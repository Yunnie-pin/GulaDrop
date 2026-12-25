import { Plus, RotateCw } from "lucide-react"
import { ButtonLink } from "../components/Button"
import { Cube } from "../components/Cube"
import { ReceivedList } from "../components/ReceivedList"
import { Title } from "../components/Title"
import { useMessages } from "../lib/i18n"
import type { DropErrorCode } from "../transfer/errors"
import type { SessionState } from "../transfer/session"

type EndedViewProps = { state: SessionState; code: DropErrorCode; wasConnected: boolean }

export function EndedView({ state, code, wasConnected }: EndedViewProps) {
  const t = useMessages()
  const { title, detail } = t.errors[code]
  const hasFiles = state.received.length > 0

  return (
    <div className={`mx-auto flex w-full max-w-150 flex-1 flex-col gap-5 ${hasFiles ? "" : "justify-center"}`}>
      <Cube fill={0} className="w-30" />
      <Title>{title}</Title>
      <p className="text-lg leading-snug">{hasFiles ? t.unfinished : detail}</p>
      {hasFiles && <ReceivedList received={state.received} peer={state.peer} />}
      <ButtonLink
        variant="primary"
        icon={wasConnected ? RotateCw : Plus}
        href="/"
        className="max-md:mt-auto md:self-start"
      >
        {wasConnected ? t.reconnect : t.newCode}
      </ButtonLink>
    </div>
  )
}
