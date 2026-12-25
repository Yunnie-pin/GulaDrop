import { Check, Copy, type LucideIcon } from "lucide-react"
import { useEffect, useState } from "react"
import { copyText } from "../lib/copy"
import { useMessages } from "../lib/i18n"
import { Button } from "./Button"

const CONFIRMATION_MS = 2000

type CopyButtonProps = { text: string; label: string; icon?: LucideIcon; compact?: boolean; className?: string }

export function CopyButton({ text, label, icon = Copy, compact, className }: CopyButtonProps) {
  const t = useMessages()
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), CONFIRMATION_MS)
    return () => clearTimeout(timer)
  }, [copied])

  return (
    <Button
      icon={copied ? Check : icon}
      compact={compact}
      className={className}
      onClick={async () => setCopied(await copyText(text))}
    >
      {copied ? t.copied : label}
    </Button>
  )
}
