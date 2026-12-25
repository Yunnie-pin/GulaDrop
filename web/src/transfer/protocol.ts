export const MEGABYTE = 1024 * 1024
export const MAX_TEXT_LENGTH = 20_000

export type FileInfo = { name: string; size: number }

export type Device = "phone" | "laptop"

export type TransferControl = { id: number } & (
  | { type: "offer"; files: FileInfo[] }
  | { type: "accept" }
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
