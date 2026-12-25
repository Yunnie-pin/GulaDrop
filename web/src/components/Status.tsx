import type { ReactNode } from "react"
import { CubeTray } from "./Cube"

type StatusProps = { title: string; detail: string; fraction: number; busy?: boolean; children?: ReactNode }

export function Status({ title, detail, fraction, busy = false, children }: StatusProps) {
  return (
    <section className="flex flex-col items-center gap-3 text-center md:gap-4">
      <CubeTray fraction={fraction} label={busy ? title : undefined} />
      <h2 className="text-[32px] leading-[1.1] font-semibold tracking-tight text-balance md:text-[46px]">{title}</h2>
      <p className="max-w-130 text-[17px] leading-snug md:text-[19px]">{detail}</p>
      {children}
    </section>
  )
}
