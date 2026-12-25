import { useEffect, useState, useSyncExternalStore } from "react"
import { Header } from "./components/Header"
import { Status } from "./components/Status"
import { announce } from "./lib/describe"
import { useMessages } from "./lib/i18n"
import { useScreenOn } from "./lib/wakeLock"
import { countUnsaved, type Session, type SessionState } from "./transfer/session"
import { ConnectedView } from "./views/ConnectedView"
import { EndedView } from "./views/EndedView"
import { OfferView } from "./views/OfferView"
import { PairingView } from "./views/PairingView"
import { TextView } from "./views/TextView"

type ViewProps = { session: Session; state: SessionState; screenMayTurnOff: boolean }

function View({ session, state, screenMayTurnOff }: ViewProps) {
  const t = useMessages()
  const [writing, setWriting] = useState(false)
  const [draft, setDraft] = useState("")
  const { phase, receiving } = state

  if (phase.name === "pairing") return <PairingView link={phase.link} expiresAt={phase.expiresAt} />
  if (phase.name === "connecting")
    return <Status title={t.connecting.title} detail={t.connecting.detail} fraction={0} />
  if (phase.name === "ended")
    return <EndedView session={session} state={state} code={phase.code} wasConnected={phase.wasConnected} />
  if (receiving && !receiving.accepted)
    return (
      <OfferView
        key={receiving.files[0]?.item}
        session={session}
        peer={state.peer}
        files={receiving.files}
        freeBytes={receiving.freeBytes}
        onDisk={state.onDisk}
      />
    )
  if (writing) {
    const send = () => {
      session.sendText(draft)
      setDraft("")
      setWriting(false)
    }
    return <TextView draft={draft} onDraft={setDraft} onBack={() => setWriting(false)} onSend={send} />
  }
  return (
    <ConnectedView
      session={session}
      state={state}
      screenMayTurnOff={screenMayTurnOff}
      onWrite={() => setWriting(true)}
    />
  )
}

export function App({ session }: { session: Session }) {
  const t = useMessages()
  const state = useSyncExternalStore(session.subscribe, session.getState)
  const { phase, peer } = state
  const warnsOnLeave = countUnsaved(state) > 0 && !state.mayLeave
  const info = phase.name === "connected" ? t.connectedTo(peer) : undefined

  const transferring = phase.name === "connected" && Boolean(state.sending?.accepted || state.receiving?.accepted)
  const screenMayTurnOff = useScreenOn(transferring)

  useEffect(() => {
    if (!warnsOnLeave) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [warnsOnLeave])

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-350 flex-col gap-6 px-5 pt-4.5 pb-2 md:gap-8 md:px-12 md:py-9">
      <Header info={info} />
      <p role="status" className="sr-only">
        {announce(t, state)}
      </p>
      <main className="flex flex-1 flex-col gap-6 md:gap-8">
        <View session={session} state={state} screenMayTurnOff={screenMayTurnOff} />
      </main>
    </div>
  )
}
