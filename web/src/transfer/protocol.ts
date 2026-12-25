export const MEGABYTE = 1024 * 1024
export const MAX_TEXT_LENGTH = 20_000

export type FileInfo = {
  name: string
  size: number
  // The path of the folder it was sent in, such as "Trip/Day 1", or "" for a file sent on its own.
  folder: string
  // All files of one folder share a number, and every other file has its own.
  item: number
}

export type PickedFile = { file: File; folder: string }

export type Device = "phone" | "laptop"

export type TransferControl = { id: number } & ( // Long offers come in parts, because a message has a size limit.
  | { type: "offer"; files: FileInfo[]; last: boolean }
  // Naming the skipped items keeps this short: they are unticked by hand, one at a time.
  | { type: "accept"; skipped: number[] }
  | { type: "decline" }
  | { type: "received"; bytes: number }
  | { type: "end"; sha256: string }
  | { type: "result"; verified: boolean }
  | { type: "cancel" }
)

export type Control =
  | TransferControl
  | { type: "hello"; device: Device }
  | { type: "text"; textId: number; text: string }
  | { type: "text-received"; textId: number }

export const totalSize = (files: readonly FileInfo[]) => files.reduce((total, { size }) => total + size, 0)

export function sendControl(channel: RTCDataChannel, control: Control): void {
  if (channel.readyState === "open") channel.send(JSON.stringify(control))
}
