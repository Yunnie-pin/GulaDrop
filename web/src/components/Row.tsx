import type { ReactNode } from "react"

type RowProps = { title: string; detail: string; multiline?: boolean; children?: ReactNode }

export function Row({ title, detail, multiline = false, children }: RowProps) {
  return (
    <li className="outline-hand flex items-center gap-3.5 bg-card px-3.5 py-3">
      <div className="min-w-0 flex-1">
        <div
          className={`text-lg font-medium ${multiline ? "line-clamp-4 wrap-anywhere whitespace-pre-wrap" : "truncate"}`}
        >
          {title}
        </div>
        <div className="text-[15px]">{detail}</div>
      </div>
      {children}
    </li>
  )
}
