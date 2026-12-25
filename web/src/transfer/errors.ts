export type DropErrorCode =
  | "canceled"
  | "peer-canceled"
  | "declined"
  | "peer-left"
  | "damaged"
  | "storage-full"
  | "link-used"
  | "link-expired"
  | "tampered"
  | "no-direct"
  | "server-busy"
  | "server-lost"
  | "unsupported"
  | "failed"

export class DropError extends Error {
  readonly code: DropErrorCode

  constructor(code: DropErrorCode) {
    super(code)
    this.code = code
  }
}

export function toDropError(error: unknown): DropError {
  if (error instanceof DropError) return error
  console.error(error)
  return new DropError(error instanceof DOMException && error.name === "QuotaExceededError" ? "storage-full" : "failed")
}
