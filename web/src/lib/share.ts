import { fileType } from "./media"

type Shareable = { name: string; blob: Blob }

const toShare = ({ name, blob }: Shareable) => ({ files: [new File([blob], name, { type: fileType(name) })] })

// Browsers only offer this over HTTPS or on localhost.
export const canShare = (file: Shareable) => "canShare" in navigator && navigator.canShare(toShare(file))

export async function share(file: Shareable): Promise<"shared" | "canceled" | "refused"> {
  try {
    await navigator.share(toShare(file))
    return "shared"
  } catch (error) {
    const name = error instanceof DOMException ? error.name : ""
    // InvalidStateError means that the share menu is still open from an earlier tap.
    return name === "AbortError" || name === "InvalidStateError" ? "canceled" : "refused"
  }
}
