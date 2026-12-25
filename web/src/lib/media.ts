const TYPES = new Map(
  Object.entries({
    avif: "image/avif",
    bmp: "image/bmp",
    gif: "image/gif",
    heic: "image/heic",
    heif: "image/heif",
    jpeg: "image/jpeg",
    jpg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    m4v: "video/mp4",
    mov: "video/quicktime",
    mp4: "video/mp4",
    webm: "video/webm",
    flac: "audio/flac",
    m4a: "audio/mp4",
    mp3: "audio/mpeg",
    ogg: "audio/ogg",
    wav: "audio/wav",
    csv: "text/csv",
    pdf: "application/pdf",
    txt: "text/plain",
  }),
)

// Received files carry no type, so it comes from the name.
export const fileType = (name: string) => TYPES.get(name.slice(name.lastIndexOf(".") + 1).toLowerCase()) ?? ""

export const isPicture = (name: string) => fileType(name).startsWith("image/")
