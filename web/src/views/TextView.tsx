import { Send } from "lucide-react"
import { Button } from "../components/Button"
import { Title } from "../components/Title"
import { useMessages } from "../lib/i18n"
import { MAX_TEXT_LENGTH } from "../transfer/protocol"

type TextViewProps = { draft: string; onDraft: (draft: string) => void; onBack: () => void; onSend: () => void }

export function TextView({ draft, onDraft, onBack, onSend }: TextViewProps) {
  const t = useMessages()

  return (
    <form
      className="mx-auto flex w-full max-w-190 flex-1 flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault()
        onSend()
      }}
    >
      <Title>{t.textTitle}</Title>
      <p className="text-lg leading-snug">{t.textDetail}</p>
      <textarea
        aria-label={t.textLabel}
        // biome-ignore lint/a11y/noAutofocus: the user just asked to write, so the keyboard should open
        autoFocus
        value={draft}
        maxLength={MAX_TEXT_LENGTH}
        onChange={({ currentTarget }) => onDraft(currentTarget.value)}
        className="outline-hand-lg min-h-40 w-full flex-1 resize-none bg-card p-5 text-xl leading-normal"
      />
      <div className="grid grid-cols-[1fr_1.5fr] gap-3">
        <Button onClick={onBack}>{t.back}</Button>
        <Button type="submit" variant="primary" icon={Send} disabled={draft.trim() === ""}>
          {t.sendText}
        </Button>
      </div>
    </form>
  )
}
