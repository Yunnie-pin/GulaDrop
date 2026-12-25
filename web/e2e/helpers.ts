import { createHash } from "node:crypto"
import { createReadStream } from "node:fs"
import { truncate, writeFile } from "node:fs/promises"
import { crc32 } from "node:zlib"
import { type Browser, type BrowserContextOptions, test as base, expect, type Page } from "@playwright/test"
import { bypassMdns } from "./network"

// Playwright leaves contexts from browser.newContext() open, and their pages would keep every received file in memory.
export const test = base.extend<{ closeContexts: undefined }>({
  closeContexts: [
    async ({ browser }, use) => {
      await use(undefined)
      await Promise.all(browser.contexts().map((context) => context.close()))
    },
    { auto: true },
  ],
})

export const MEGABYTE = 1024 * 1024
export const INSECURE_ORIGIN = "http://guladrop.test:4180"

export const statusOf = (page: Page) => page.getByRole("status")
export const click = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).click()

export async function sha256(path: string): Promise<string> {
  const hash = createHash("sha256")
  for await (const chunk of createReadStream(path)) hash.update(chunk as Buffer)
  return hash.digest("hex")
}

export async function writeEmptyFile(path: string, bytes: number): Promise<void> {
  await writeFile(path, "")
  await truncate(path, bytes)
}

// Reads what a button copies without touching the clipboard that parallel tests share.
export async function copiedBy(page: Page, press: () => Promise<void>): Promise<string> {
  await page.evaluate(() => {
    document.documentElement.dataset.copied = ""
    const record = (text: string) => {
      document.documentElement.dataset.copied = text
    }
    if (navigator.clipboard) navigator.clipboard.writeText = async (text) => record(text)
    else document.addEventListener("copy", () => record((document.activeElement as HTMLTextAreaElement).value))
  })
  await press()
  await expect(page.locator("html")).not.toHaveAttribute("data-copied", "")
  return (await page.locator("html").getAttribute("data-copied")) ?? ""
}

export const pairingLink = (page: Page) => copiedBy(page, () => page.getByRole("button", { name: "Copy link" }).click())

export async function openPage(browser: Browser, name: string, options?: BrowserContextOptions): Promise<Page> {
  const page = await (await browser.newContext(options)).newPage()
  page.on("console", (message) => {
    if (message.type() === "error") console.log(`[${name}] ${message.text()}`)
  })
  if (test.info().project.name === "webkit") await bypassMdns(page)
  return page
}

export async function openHost(browser: Browser, origin = "", options?: BrowserContextOptions) {
  const page = await openPage(browser, "host", options)
  await page.goto(`${origin}/`)
  return { page, link: await pairingLink(page) }
}

// Waits longer than the app does, so a failure shows its reason instead of "Connecting".
export const expectConnected = (page: Page) => expect(statusOf(page)).toHaveText("Ready to send", { timeout: 20_000 })

export async function openPair(
  browser: Browser,
  origin = "",
  guestOptions?: BrowserContextOptions,
  guestBrowser = browser,
) {
  const { page: host, link } = await openHost(browser, origin)
  const guest = await openPage(guestBrowser, "guest", guestOptions)
  await guest.goto(link)
  for (const page of [host, guest]) await expectConnected(page)
  return { host, guest, link }
}

export async function offerFiles(from: Page, to: Page, paths: string[]): Promise<void> {
  await from.getByLabel("Choose files").setInputFiles(paths)
  await expect(to.getByRole("button", { name: "Accept" })).toBeVisible()
}

export async function save(page: Page, name: string): Promise<string> {
  const download = page.waitForEvent("download")
  await page.getByRole("link", { name: `Save ${name}` }).click()
  // WebKit on Linux suggests underscores for spaces.
  expect((await download).suggestedFilename().replaceAll("_", " ")).toBe(name)
  return (await download).path()
}

// Private windows in WebKit have no disk storage, and Playwright only opens private windows.
export async function storesOnDisk(page: Page): Promise<boolean> {
  if (test.info().project.name !== "webkit") return page.evaluate(() => isSecureContext)
  return page.evaluate(async () => {
    if (!isSecureContext || !("createWritable" in FileSystemFileHandle.prototype)) return false
    return navigator.storage.getDirectory().then(
      () => true,
      () => false,
    )
  })
}

export async function startLargeTransfer(from: Page, to: Page, path: string): Promise<void> {
  await writeEmptyFile(path, 300 * MEGABYTE)
  await offerFiles(from, to, [path])
  await click(to, "Accept")
  await expect
    .poll(async () => Number(await from.getByRole("progressbar").getAttribute("aria-valuenow")), { intervals: [20] })
    .toBeGreaterThan(0)
}

// Reads an archive the way unpacking programs do: from the list at its end.
export function readZip(zip: Buffer): Record<string, string> {
  const end = zip.lastIndexOf(Buffer.from("PK\x05\x06", "latin1"))
  const files: Record<string, string> = {}
  let entry = zip.readUInt32LE(end + 16)
  for (let left = zip.readUInt16LE(end + 10); left > 0; left -= 1) {
    expect(zip.readUInt32LE(entry)).toBe(0x02014b50)
    const [size, nameLength, extraLength] = [
      zip.readUInt32LE(entry + 24),
      zip.readUInt16LE(entry + 28),
      zip.readUInt16LE(entry + 30),
    ]
    const name = zip.toString("utf8", entry + 46, entry + 46 + nameLength)
    const local = zip.readUInt32LE(entry + 42)
    expect(zip.readUInt32LE(local)).toBe(0x04034b50)
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28)
    const content = zip.subarray(start, start + size)
    expect(crc32(content)).toBe(zip.readUInt32LE(entry + 16))
    files[name] = content.toString()
    entry += 46 + nameLength + extraLength
  }
  return files
}
