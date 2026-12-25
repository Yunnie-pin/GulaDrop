import { totalSize } from "../transfer/protocol"
import { type ActiveTransfer, countUnsaved, type Outcome, type SessionState } from "../transfer/session"
import type { Messages, Notice } from "./i18n"

export function transferFraction({ files, bytes }: ActiveTransfer): number {
  const total = totalSize(files)
  return total === 0 ? 0 : bytes / total
}

export function describeTransfer(
  t: Messages,
  kind: "sending" | "receiving",
  transfer: ActiveTransfer,
  formatSize: (bytes: number) => string,
): Notice {
  const count = transfer.files.length
  const total = formatSize(totalSize(transfer.files))
  if (!transfer.accepted) return { title: t.awaiting, detail: t.offered(count, total) }
  const percent = Math.floor(transferFraction(transfer) * 100)
  const progress = `${percent}%, ${t.ofTotal(formatSize(transfer.bytes), total)}`
  const { bytesPerSecond } = transfer
  if (!bytesPerSecond) return { title: t[kind](count), detail: progress }
  const left = t.timeLeft((totalSize(transfer.files) - transfer.bytes) / bytesPerSecond)
  return { title: t[kind](count), detail: `${progress}, ${formatSize(bytesPerSecond)}/s, ${left}` }
}

export function describeOutcome(t: Messages, outcome: Outcome, unsaved: number): Notice {
  switch (outcome.type) {
    case "sent":
      return t.sent(outcome.count, outcome.skipped)
    case "received":
      return t.received(outcome.count, unsaved)
    case "text-sending":
      return t.textSending
    case "text-sent":
      return t.textSent
    case "text-received":
      return t.textReceived
    case "stopped":
      return t.errors[outcome.code]
  }
}

export function announce(t: Messages, state: SessionState): string {
  const { phase, receiving, sending, interrupted, outcome, peer } = state
  if (phase.name === "pairing") return t.waiting
  if (phase.name === "connecting") return t.connecting.title
  if (phase.name === "ended") return t.errors[phase.code].title
  if (interrupted) return t.interrupted.title
  if (receiving) return receiving.accepted ? t.receiving(receiving.files.length) : t.offer(peer, receiving.files.length)
  if (sending) return sending.accepted ? t.sending(sending.files.length) : t.awaiting
  return outcome ? describeOutcome(t, outcome, countUnsaved(state)).title : t.ready
}
