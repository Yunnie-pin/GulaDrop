import type { ReactNode } from "react"

type RowProps = {
  title: string
  detail: string
  multiline?: boolean
  lead?: ReactNode
  // Draws a bar. The text says the same, so screen readers skip it.
  fraction?: number | undefined
  children?: ReactNode
  // Buttons on a line of their own, for screens that would otherwise be too narrow for the name.
  below?: ReactNode
}

export function Row({ title, detail, multiline = false, lead, fraction, children, below }: RowProps) {
  return (
    <li className="outline-hand flex flex-wrap items-center gap-3.5 bg-card px-3.5 py-3">
      {lead}
      <div className="min-w-0 flex-1">
        <div
          className={`text-lg font-medium ${multiline ? "line-clamp-4 wrap-anywhere whitespace-pre-wrap" : "truncate"}`}
        >
          {title}
        </div>
        <div className="text-[15px]">{detail}</div>
        {fraction !== undefined && (
          <div aria-hidden="true" className="mt-1.5 h-3 overflow-hidden rounded-lg border-[2.5px] border-ink">
            <div className="h-full bg-primary" style={{ width: `${fraction * 100}%` }} />
          </div>
        )}
      </div>
      {children}
      {below && <div className="flex w-full gap-2.5 *:flex-1">{below}</div>}
    </li>
  )
}
