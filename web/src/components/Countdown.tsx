import { useEffect, useState } from "react"
import { useMessages } from "../lib/i18n"
import { CODE_LIFETIME_MS } from "../transfer/session"
import { CubeTray } from "./Cube"

// Ten cubes for ten minutes.
export function Countdown({ expiresAt }: { expiresAt: number }) {
  const t = useMessages()
  const [now, setNow] = useState(Date.now)

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  const seconds = Math.ceil(Math.min(CODE_LIFETIME_MS, Math.max(0, expiresAt - now)) / 1000)
  return (
    <>
      <CubeTray fraction={(seconds * 1000) / CODE_LIFETIME_MS} small />
      <p role="timer" className="text-lg tabular-nums">
        {t.expiresIn(seconds)}
      </p>
    </>
  )
}
