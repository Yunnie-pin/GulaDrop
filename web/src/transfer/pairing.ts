import { xchacha20poly1305 } from "@noble/ciphers/chacha.js"
import { hkdf } from "@noble/hashes/hkdf.js"
import { sha256 } from "@noble/hashes/sha2.js"

const SECRET_BYTES = 16
const NONCE_BYTES = 24

export type Role = "host" | "guest"

export type Pairing = {
  room: string
  seal: (message: string) => Uint8Array<ArrayBuffer>
  open: (sealed: Uint8Array) => string
}

const encoder = new TextEncoder()
const decoder = new TextDecoder()

const toBase64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "")

const fromBase64Url = (text: string) =>
  Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (character) => character.charCodeAt(0))

const derive = (secret: string, purpose: string, length: number) =>
  hkdf(sha256, fromBase64Url(secret), undefined, encoder.encode(`guladrop/1/${purpose}`), length)

export const createSecret = () => toBase64Url(crypto.getRandomValues(new Uint8Array(SECRET_BYTES)))

export const secretFromHash = (hash: string): string | undefined => /^#([\w-]{22})$/.exec(hash)?.[1]

export function createPairing(secret: string, role: Role): Pairing {
  const key = derive(secret, "key", 32)
  const counters = { host: 0, guest: 0 }
  const peer: Role = role === "host" ? "guest" : "host"

  // Binding each message to its sender and position stops the server from reflecting, replaying, or reordering it.
  const cipher = (nonce: Uint8Array, sender: Role) =>
    xchacha20poly1305(key, nonce, encoder.encode(`${sender}/${counters[sender]}`))

  return {
    room: toBase64Url(derive(secret, "room", SECRET_BYTES)),
    seal: (message) => {
      const nonce = crypto.getRandomValues(new Uint8Array(NONCE_BYTES))
      const encrypted = cipher(nonce, role).encrypt(encoder.encode(message))
      counters[role] += 1
      const sealed = new Uint8Array(NONCE_BYTES + encrypted.length)
      sealed.set(nonce)
      sealed.set(encrypted, NONCE_BYTES)
      return sealed
    },
    open: (sealed) => {
      const message = cipher(sealed.subarray(0, NONCE_BYTES), peer).decrypt(sealed.subarray(NONCE_BYTES))
      counters[peer] += 1
      return decoder.decode(message)
    },
  }
}
