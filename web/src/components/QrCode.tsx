import { create } from "qrcode"
import { useMemo } from "react"

const QUIET_ZONE = 3

function toPath(text: string) {
  const { size, data } = create(text).modules
  let path = ""
  for (let index = 0; index < data.length; index += 1) {
    if (data[index]) path += `M${index % size} ${Math.floor(index / size)}h1v1h-1z`
  }
  return { size, path }
}

export function QrCode({ text, label }: { text: string; label: string }) {
  const { size, path } = useMemo(() => toPath(text), [text])
  const side = size + QUIET_ZONE * 2

  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`${-QUIET_ZONE} ${-QUIET_ZONE} ${side} ${side}`}
      shapeRendering="crispEdges"
      className="outline-hand-lg w-full max-w-75 bg-white md:max-w-110"
    >
      <path d={path} fill="#2a1458" />
    </svg>
  )
}
