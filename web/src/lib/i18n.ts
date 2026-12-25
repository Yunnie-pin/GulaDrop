import type { DropErrorCode } from "../transfer/errors"
import type { Device } from "../transfer/protocol"
import { createPreference } from "./preference"

export const LOCALES = ["id", "en"] as const

export type Locale = (typeof LOCALES)[number]

export type Notice = { title: string; detail: string }

export type Messages = {
  language: string
  themeToLight: string
  themeToDark: string
  invite: Notice
  private: string
  waiting: string
  steps: readonly string[]
  expiresIn: (seconds: number) => string
  freshCode: string
  qrLabel: string
  localOnly: (example: string) => string
  copyLink: string
  copy: string
  copied: string
  connecting: Notice
  connectedTo: (peer: Device | undefined) => string
  fromPeer: (peer: Device | undefined) => string
  empty: string
  ready: string
  dropHere: string
  pickFiles: string
  pickFolder: string
  addFiles: string
  folderUnreadable: string
  folder: (count: number, size: string) => string
  saveFolder: string
  arrived: (done: number, total: number) => string
  sendingNow: string
  intactAt: (peer: Device | undefined) => string
  waitingTurn: string
  skipped: (count: number) => string
  next: string
  nextWaits: string
  nextStopped: string
  sendQueued: string
  removeQueued: (name: string) => string
  pickOffered: string
  picked: (count: number, total: number, size: string) => string
  nonePicked: string
  acceptSome: (count: number) => string
  writeText: string
  textTitle: string
  textDetail: string
  textLabel: string
  sendText: string
  back: string
  text: string
  intact: string
  saved: string
  save: string
  saveFile: (name: string) => string
  share: string
  shareFile: (name: string) => string
  shareRefused: string
  saveAll: string
  remove: string
  removeFile: (name: string) => string
  removeText: string
  removeSaved: string
  removeUnsaved: string
  keep: string
  cancel: string
  accept: string
  decline: string
  total: (size: string) => string
  ofTotal: (done: string, total: string) => string
  offer: (peer: Device | undefined, count: number) => string
  largeFiles: string
  lowSpace: (free: string) => string
  keepScreenOn: string
  timeLeft: (seconds: number) => string
  awaiting: string
  offered: (count: number, size: string) => string
  sending: (count: number) => string
  receiving: (count: number) => string
  sent: (count: number, skipped: number) => Notice
  received: (count: number, unsaved: number) => Notice
  textSending: Notice
  textSent: Notice
  textReceived: Notice
  interrupted: Notice & { advice: string }
  unfinished: string
  unsaved: (count: number) => string
  discard: string
  reconnect: string
  newCode: string
  errors: Record<DropErrorCode, Notice>
}

const clock = (seconds: number, separator: string) =>
  `${Math.floor(seconds / 60)}${separator}${String(seconds % 60).padStart(2, "0")}`

// Rounds up in steps that grow with the time, so the text does not change with every update.
function duration(seconds: number, sec: string, min: string, hr: string): string {
  if (seconds <= 55) return `${Math.max(5, Math.ceil(seconds / 5) * 5)} ${sec}`
  const minutes = Math.ceil(seconds / 60)
  if (minutes < 60) return `${minutes} ${min}`
  const rest = minutes % 60
  return `${Math.floor(minutes / 60)} ${hr}${rest > 0 ? ` ${rest} ${min}` : ""}`
}

const id: Messages = {
  language: "Bahasa",
  themeToLight: "Ganti ke mode terang",
  themeToDark: "Ganti ke mode gelap",
  invite: {
    title: "Ada yang mau dikirim?",
    detail: "Pindai kode ini dengan kamera HP. Kedua perangkat harus memakai Wi-Fi yang sama.",
  },
  private: "Tanpa akun. File tidak pernah melewati server.",
  waiting: "Menunggu perangkat lain",
  steps: ["Sambungkan HP ke Wi-Fi yang sama", "Pindai kode ini dengan kamera HP", "Pilih file di perangkat mana pun"],
  expiresIn: (seconds) => `Berlaku ${clock(seconds, ".")} lagi`,
  freshCode: "Kode baru",
  qrLabel: "Kode QR untuk menyambungkan perangkat lain",
  localOnly: (example) =>
    `Kode ini hanya berfungsi di komputer ini. Agar HP bisa memindainya, buka GulaDrop lewat alamat IP komputer ini, misalnya ${example}.`,
  copyLink: "Salin tautan",
  copy: "Salin",
  copied: "Tersalin",
  connecting: { title: "Menyambungkan", detail: "Biasanya hanya beberapa detik." },
  connectedTo: (peer) => `Terhubung dengan ${peerName.id[peer ?? "other"]}`,
  fromPeer: (peer) => `Dari ${peerName.id[peer ?? "other"]}`,
  empty: "Belum ada. File dan teks yang datang akan muncul di sini.",
  ready: "Siap mengirim",
  dropHere: "Seret file atau folder ke sini",
  pickFiles: "Pilih file",
  pickFolder: "Pilih folder",
  addFiles: "Tambah file",
  folderUnreadable: "Ada folder yang kosong atau tidak bisa dibaca, jadi tidak ikut dikirim.",
  folder: (count, size) => `Folder, ${count} file, ${size}`,
  saveFolder: "Simpan ZIP",
  arrived: (done, total) => `${done} dari ${total} sudah tiba`,
  sendingNow: "Sedang dikirim",
  intactAt: (peer) => `utuh di ${peerName.id[peer ?? "other"]}`,
  waitingTurn: "menunggu",
  skipped: (count) => `${count} file dilewati perangkat lain.`,
  next: "Berikutnya",
  nextWaits: "Dikirim setelah ini selesai. Perangkat lain tetap harus menerimanya dulu.",
  nextStopped: "Belum dikirim, karena kiriman sebelumnya berhenti.",
  sendQueued: "Kirim sekarang",
  removeQueued: (name) => `Hapus ${name} dari antrean`,
  pickOffered: "Hilangkan centang pada yang tidak perlu.",
  picked: (count, total, size) => `${count} dari ${total} file, ${size}`,
  nonePicked: "Belum ada file yang dipilih",
  acceptSome: (count) => `Terima ${count} file`,
  writeText: "Tulis teks",
  textTitle: "Tulis teks",
  textDetail: "Langsung muncul di perangkat lain dengan tombol Salin.",
  textLabel: "Teks untuk dikirim",
  sendText: "Kirim teks",
  back: "Kembali",
  text: "Teks",
  intact: "utuh",
  saved: "sudah disimpan",
  save: "Simpan",
  saveFile: (name) => `Simpan ${name}`,
  share: "Bagikan",
  shareFile: (name) => `Bagikan ${name}`,
  shareRefused: "Tidak bisa dibagikan. Simpan saja.",
  saveAll: "Simpan semua (ZIP)",
  remove: "Hapus",
  removeFile: (name) => `Hapus ${name}`,
  removeText: "Hapus teks",
  removeSaved: "Pastikan unduhannya sudah selesai.",
  removeUnsaved: "Belum disimpan.",
  keep: "Jangan",
  cancel: "Batalkan",
  accept: "Terima",
  decline: "Tolak",
  total: (size) => `Total ${size}`,
  ofTotal: (done, total) => `${done} dari ${total}`,
  offer: (peer, count) => `${capitalize(peerName.id[peer ?? "other"])} mau kirim ${count} file`,
  largeFiles:
    "Ukurannya besar, dan browser ini mungkin menampungnya di memori. Kalau halaman tertutup sendiri, kirim dalam bagian yang lebih kecil.",
  lowSpace: (free) =>
    `Ruang di perangkat ini mungkin tidak cukup. Browser hanya bisa memakai sekitar ${free}. Kosongkan ruang dulu, atau minta file dikirim sebagian.`,
  keepScreenOn: "Biarkan layar menyala dan halaman ini terbuka sampai selesai.",
  timeLeft: (seconds) => `sisa ${duration(seconds, "detik", "menit", "jam")}`,
  awaiting: "Menunggu persetujuan",
  offered: (count, size) => `${count} file, ${size}`,
  sending: (count) => `Mengirim ${count} file`,
  receiving: (count) => `Menerima ${count} file`,
  sent: (count, skipped) => ({
    title: `${count} file terkirim`,
    detail: `Semua utuh di perangkat lain.${skipped > 0 ? ` ${id.skipped(skipped)}` : ""}`,
  }),
  received: (count, unsaved) => ({
    title: `${count} file diterima`,
    detail:
      unsaved === 0
        ? "Semua utuh. Tidak ada lagi yang perlu disimpan."
        : `Semua utuh. ${unsaved} belum disimpan. Simpan sebelum menutup halaman.`,
  }),
  textSending: { title: "Mengirim teks", detail: "Menunggu konfirmasi dari perangkat lain." },
  textSent: { title: "Teks terkirim", detail: "Sudah muncul di perangkat lain." },
  textReceived: { title: "Teks diterima", detail: "Salin dari daftar di bawah." },
  interrupted: {
    title: "Koneksi terganggu",
    detail: "Mencoba menyambung lagi.",
    advice: "Pastikan Wi-Fi di kedua perangkat menyala. Transfer berlanjut sendiri kalau koneksi pulih.",
  },
  unfinished: "File yang sudah utuh masih bisa disimpan. Yang belum selesai perlu dikirim ulang.",
  unsaved: (count) => `${count} file belum disimpan dan akan hilang kalau Anda menyambung lagi.`,
  discard: "Buang dan sambungkan",
  reconnect: "Sambungkan lagi",
  newCode: "Buat kode di perangkat ini",
  errors: {
    canceled: { title: "Dibatalkan", detail: "Transfer dihentikan." },
    "peer-canceled": { title: "Dibatalkan perangkat lain", detail: "Transfer dihentikan." },
    declined: { title: "Kiriman ditolak", detail: "Perangkat lain tidak menerima file ini." },
    "peer-left": { title: "Perangkat lain terputus", detail: "Sambungkan lagi untuk mengirim." },
    damaged: { title: "File rusak di jalan", detail: "Kirim ulang file ini." },
    "storage-full": { title: "Penyimpanan penuh", detail: "Kosongkan ruang di perangkat penerima, lalu coba lagi." },
    "link-used": { title: "Kode ini sudah dipakai", detail: "Setiap kode hanya untuk satu perangkat." },
    "link-expired": {
      title: "Kode ini sudah tidak berlaku",
      detail: "Setiap kode hanya untuk satu perangkat dan berlaku 10 menit. Buat kode baru, lalu pindai lagi.",
    },
    tampered: {
      title: "Penyambungan dihentikan",
      detail: "Pesan penyambungan diubah di tengah jalan. Buat kode baru di jaringan yang Anda percaya.",
    },
    "no-direct": {
      title: "Tidak bisa tersambung langsung",
      detail: "Pastikan kedua perangkat memakai Wi-Fi yang sama, lalu buat kode baru.",
    },
    "server-busy": {
      title: "Terlalu banyak kode terbuka",
      detail: "Tutup halaman GulaDrop lain yang tidak dipakai, atau coba lagi beberapa menit lagi.",
    },
    "server-lost": { title: "Server tidak terjangkau", detail: "Periksa koneksi, lalu coba lagi." },
    unsupported: {
      title: "Browser ini tidak didukung",
      detail:
        "WebRTC tidak tersedia. Matikan Mode Lockdown di iPhone, atau pakai Chrome, Firefox, atau Safari terbaru.",
    },
    failed: { title: "Terjadi kesalahan", detail: "Coba lagi." },
  },
}

const plural = (count: number) => (count === 1 ? "1 file" : `${count} files`)

const en: Messages = {
  language: "Language",
  themeToLight: "Switch to light mode",
  themeToDark: "Switch to dark mode",
  invite: {
    title: "Got something to send?",
    detail: "Scan this code with your phone camera. Both devices need to be on the same Wi-Fi.",
  },
  private: "No account. Files never pass through a server.",
  waiting: "Waiting for the other device",
  steps: ["Connect the phone to the same Wi-Fi", "Scan this code with its camera", "Choose files on either device"],
  expiresIn: (seconds) => `Works for ${clock(seconds, ":")} more`,
  freshCode: "New code",
  qrLabel: "QR code to connect the other device",
  localOnly: (example) =>
    `This code only works on this computer. To scan it with a phone, open GulaDrop at this computer's IP address, such as ${example}.`,
  copyLink: "Copy link",
  copy: "Copy",
  copied: "Copied",
  connecting: { title: "Connecting", detail: "This usually takes a few seconds." },
  connectedTo: (peer) => `Connected to ${peerName.en[peer ?? "other"]}`,
  fromPeer: (peer) => `From ${peerName.en[peer ?? "other"]}`,
  empty: "Nothing yet. Files and text that arrive will show up here.",
  ready: "Ready to send",
  dropHere: "Drop files or folders here",
  pickFiles: "Choose files",
  pickFolder: "Choose a folder",
  addFiles: "Add files",
  folderUnreadable: "A folder was empty or could not be read, so it was left out.",
  folder: (count, size) => `Folder, ${plural(count)}, ${size}`,
  saveFolder: "Save ZIP",
  arrived: (done, total) => `${done} of ${total} here`,
  sendingNow: "Sending now",
  intactAt: (peer) => `intact on ${peerName.en[peer ?? "other"]}`,
  waitingTurn: "waiting",
  skipped: (count) => `The other device skipped ${plural(count)}.`,
  next: "Up next",
  nextWaits: "Sent once this is done. The other device still has to accept it first.",
  nextStopped: "Not sent, because the previous transfer stopped.",
  sendQueued: "Send now",
  removeQueued: (name) => `Remove ${name} from the queue`,
  pickOffered: "Untick anything you do not need.",
  picked: (count, total, size) => `${count} of ${plural(total)}, ${size}`,
  nonePicked: "No files chosen yet",
  acceptSome: (count) => `Accept ${plural(count)}`,
  writeText: "Write text",
  textTitle: "Write text",
  textDetail: "It shows up on the other device right away, with a Copy button.",
  textLabel: "Text to send",
  sendText: "Send text",
  back: "Back",
  text: "Text",
  intact: "intact",
  saved: "saved",
  save: "Save",
  saveFile: (name) => `Save ${name}`,
  share: "Share",
  shareFile: (name) => `Share ${name}`,
  shareRefused: "This cannot be shared. Save it instead.",
  saveAll: "Save all (ZIP)",
  remove: "Remove",
  removeFile: (name) => `Remove ${name}`,
  removeText: "Remove text",
  removeSaved: "Check that the download has finished.",
  removeUnsaved: "Not saved yet.",
  keep: "Keep",
  cancel: "Cancel",
  accept: "Accept",
  decline: "Decline",
  total: (size) => `${size} in total`,
  ofTotal: (done, total) => `${done} of ${total}`,
  offer: (peer, count) => `${capitalize(peerName.en[peer ?? "other"])} wants to send ${plural(count)}`,
  largeFiles:
    "This is a lot of data, and your browser may keep it in memory. If the page closes by itself, send smaller parts.",
  lowSpace: (free) =>
    `This device may not have enough room. The browser can only use about ${free}. Free up space first, or ask for fewer files at a time.`,
  keepScreenOn: "Keep the screen on and this page open until it is done.",
  timeLeft: (seconds) => `${duration(seconds, "sec", "min", "hr")} left`,
  awaiting: "Waiting for approval",
  offered: (count, size) => `${plural(count)}, ${size}`,
  sending: (count) => `Sending ${plural(count)}`,
  receiving: (count) => `Receiving ${plural(count)}`,
  sent: (count, skipped) => ({
    title: `${plural(count)} sent`,
    detail: `Everything arrived intact.${skipped > 0 ? ` ${en.skipped(skipped)}` : ""}`,
  }),
  received: (count, unsaved) => ({
    title: `${plural(count)} received`,
    detail:
      unsaved === 0
        ? "Everything is intact. Nothing left to save."
        : `Everything is intact. ${unsaved} not saved yet. Save before closing the page.`,
  }),
  textSending: { title: "Sending text", detail: "Waiting for the other device to confirm." },
  textSent: { title: "Text sent", detail: "It is on the other device now." },
  textReceived: { title: "Text received", detail: "Copy it from the list below." },
  interrupted: {
    title: "Connection interrupted",
    detail: "Trying to reconnect.",
    advice: "Check that Wi-Fi is on for both devices. The transfer continues by itself once the connection is back.",
  },
  unfinished: "Files that arrived intact can still be saved. Anything unfinished has to be sent again.",
  unsaved: (count) =>
    `${plural(count)} ${count === 1 ? "is" : "are"} not saved yet and will be lost if you connect again.`,
  discard: "Discard and connect",
  reconnect: "Connect again",
  newCode: "Create a code on this device",
  errors: {
    canceled: { title: "Canceled", detail: "The transfer was stopped." },
    "peer-canceled": { title: "The other device canceled", detail: "The transfer was stopped." },
    declined: { title: "The files were declined", detail: "The other device did not accept them." },
    "peer-left": { title: "The other device disconnected", detail: "Connect again to send more." },
    damaged: { title: "The file arrived damaged", detail: "Send it again." },
    "storage-full": { title: "Storage is full", detail: "Free up space on the receiving device, then try again." },
    "link-used": { title: "This code is already in use", detail: "Each code works for one device only." },
    "link-expired": {
      title: "This code no longer works",
      detail: "Each code works for one device and 10 minutes. Create a new code, then scan again.",
    },
    tampered: {
      title: "Connecting was stopped",
      detail: "The pairing messages were altered on the way. Create a new code on a network you trust.",
    },
    "no-direct": {
      title: "Could not connect directly",
      detail: "Check that both devices are on the same Wi-Fi, then create a new code.",
    },
    "server-busy": {
      title: "Too many codes are open",
      detail: "Close other GulaDrop pages you are not using, or try again in a few minutes.",
    },
    "server-lost": { title: "Could not reach the server", detail: "Check your connection, then try again." },
    unsupported: {
      title: "This browser is not supported",
      detail: "WebRTC is not available. Turn off Lockdown Mode on iPhone, or use a recent Chrome, Firefox, or Safari.",
    },
    failed: { title: "Something went wrong", detail: "Try again." },
  },
}

const peerName: Record<Locale, Record<Device | "other", string>> = {
  id: { phone: "HP", laptop: "laptop", other: "perangkat lain" },
  en: { phone: "the phone", laptop: "the laptop", other: "the other device" },
}

const messages: Record<Locale, Messages> = { id, en }

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

const preference = createPreference<Locale>({
  key: "guladrop:locale",
  values: LOCALES,
  fallback: () => (navigator.language.toLowerCase().startsWith("id") ? "id" : "en"),
  apply: (locale) => {
    document.documentElement.lang = locale
  },
})

export const useLocale = preference.use
export const setLocale = preference.set
export const useMessages = () => messages[useLocale()]

const UNITS = ["B", "KB", "MB", "GB"]

export function useFormatSize() {
  const locale = useLocale()
  return (bytes: number) => {
    const unit = Math.min(UNITS.length - 1, Math.floor(Math.log2(Math.max(bytes, 1)) / 10))
    return `${(bytes / 1024 ** unit).toLocaleString(locale, { maximumFractionDigits: 1 })} ${UNITS[unit]}`
  }
}
