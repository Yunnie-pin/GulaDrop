import { useId } from "react"

const OUTLINE = "M8 19C16 13 24 8 32 6c9 2 17 6 24 12 1 10 1 20-1 29-7 5-14 9-23 11-8-2-16-6-23-11C7 38 7 28 8 19z"
const SEAMS = "M13 22c6 3 12 5 18 8 6-3 12-6 19-8M32 34c-1 6-1 11 0 17"
const TOP = 6
const BOTTOM = 58

export function Cube({ fill, className = "" }: { fill: number; className?: string }) {
  const clipId = useId()
  const full = fill >= 1

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 64 64"
      fill="none"
      strokeWidth="3.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`stroke-ink ${className}`}
    >
      {fill > 0 && (
        <>
          <clipPath id={clipId}>
            <rect y={BOTTOM - (BOTTOM - TOP) * fill} width="64" height="64" />
          </clipPath>
          <path d={OUTLINE} clipPath={full ? undefined : `url(#${clipId})`} className="fill-cube stroke-none" />
        </>
      )}
      <path d={OUTLINE} strokeDasharray={full ? undefined : "1 7"} />
      {full && <path d={SEAMS} className="stroke-seam" />}
    </svg>
  )
}

const CUBES = Array.from({ length: 10 }, (_, index) => index)

type CubeTrayProps = { fraction: number; label?: string | undefined; small?: boolean }

export function CubeTray({ fraction, label, small = false }: CubeTrayProps) {
  const cubes = CUBES.map((index) => (
    <Cube key={index} fill={Math.min(1, Math.max(0, fraction * CUBES.length - index))} className="w-full max-w-23" />
  ))
  const layout = small
    ? "grid w-full max-w-90 grid-cols-10 gap-1.5"
    : "grid w-full max-w-80 grid-cols-5 justify-items-center gap-1.5 md:max-w-250 md:grid-cols-10 md:gap-2"

  if (!label) return <div className={layout}>{cubes}</div>
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.floor(fraction * 100)}
      className={layout}
    >
      {cubes}
    </div>
  )
}
