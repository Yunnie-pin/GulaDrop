import { TriangleAlert } from "lucide-react"

export function Note({ children }: { children: string }) {
  return (
    <p className="outline-hand flex gap-3 bg-card px-4 py-3.5 leading-snug">
      <TriangleAlert aria-hidden="true" className="size-6 shrink-0" />
      <span>{children}</span>
    </p>
  )
}
