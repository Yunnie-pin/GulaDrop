// Long enough for the browser to have started reading, even when it first asks where to save.
const KEEP_URL_MS = 10 * 60 * 1000

export function download(blob: Blob, name: string): void {
  const link = document.createElement("a")
  link.href = URL.createObjectURL(blob)
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), KEEP_URL_MS)
}
