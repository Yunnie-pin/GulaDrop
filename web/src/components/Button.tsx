import type { LucideIcon } from "lucide-react"
import type { ComponentProps, ReactNode } from "react"

type Variant = "primary" | "plain"

type Look = { variant?: Variant; icon?: LucideIcon; compact?: boolean }

const variants: Record<Variant, string> = {
  primary: "bg-primary text-on-primary",
  plain: "bg-card text-text",
}

const lookClass = ({ variant = "plain", compact = false }: Look, className = "") =>
  `inline-flex shrink-0 cursor-pointer items-center justify-center gap-2.5 rounded-[20px] border-3 border-ink font-medium whitespace-nowrap active:scale-95 motion-safe:transition-transform disabled:pointer-events-none disabled:opacity-50 ${compact ? "h-[46px] px-4 text-[17px]" : "h-14 px-4 text-[17px] sm:px-6 sm:text-lg"} ${variants[variant]} ${className}`

function Content({ icon: Icon, children }: { icon: LucideIcon | undefined; children: ReactNode }) {
  return (
    <>
      {Icon && <Icon aria-hidden="true" className="size-5 shrink-0" strokeWidth={2.2} />}
      <span>{children}</span>
    </>
  )
}

export function Button({ variant, icon, compact, className, children, ...props }: ComponentProps<"button"> & Look) {
  return (
    <button type="button" className={lookClass({ variant, compact }, className)} {...props}>
      <Content icon={icon}>{children}</Content>
    </button>
  )
}

export function ButtonLink({ variant, icon, compact, className, children, ...props }: ComponentProps<"a"> & Look) {
  return (
    <a className={lookClass({ variant, compact }, className)} {...props}>
      <Content icon={icon}>{children}</Content>
    </a>
  )
}

type FileButtonProps = Look & {
  onFiles: (files: File[]) => void
  folder?: boolean
  className?: string
  children: ReactNode
}

export function FileButton({ variant, icon, compact, onFiles, folder, className, children }: FileButtonProps) {
  return (
    <label className={`has-focus-ring ${lookClass({ variant, compact }, className)}`}>
      <input
        type="file"
        multiple
        webkitdirectory={folder ? "" : undefined}
        className="sr-only"
        onChange={({ currentTarget }) => {
          onFiles([...(currentTarget.files ?? [])])
          currentTarget.value = ""
        }}
      />
      <Content icon={icon}>{children}</Content>
    </label>
  )
}
