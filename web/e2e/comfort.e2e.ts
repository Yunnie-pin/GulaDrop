import { readFile, writeFile } from "node:fs/promises"
import { crc32 } from "node:zlib"
import { devices, expect, type Page } from "@playwright/test"
import { createZip } from "../src/lib/zip"
import { createRateMeter } from "../src/transfer/rate"
import {
  click,
  INSECURE_ORIGIN,
  offerFiles,
  openHost,
  openPage,
  openPair,
  save,
  startLargeTransfer,
  statusOf,
  storesOnDisk,
  test,
} from "./helpers"

const { defaultBrowserType: _, ...phone } = devices["Pixel 7"]

// Reads an archive the way unpacking programs do: from the list at its end.
function readZip(zip: Buffer): Record<string, string> {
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

async function receive(host: Page, guest: Page, paths: string[]): Promise<void> {
  await offerFiles(host, guest, paths)
  await click(guest, "Accept")
  await expect(statusOf(host)).toHaveText(paths.length === 1 ? "1 file sent" : `${paths.length} files sent`)
}

test("the speed averages the last seconds and starts out unknown", () => {
  const meter = createRateMeter(0)
  expect(meter(500, 500)).toBeUndefined()
  expect(meter(2000, 1000)).toBe(2000)
  for (let second = 2; second <= 20; second += 1) meter(2000 + (second - 1) * 100, second * 1000)
  expect(meter(4000, 21_000)).toBe(100)
})

test("names in an archive are safe and unique", async () => {
  const names = [
    ...["a.txt", "A.txt", "a.txt", "a (2).txt", "../up.txt", "..", "", ".env", ".env", "gula 🍬.txt"],
    ...["b", "b.", "b. .", "CON.txt", "com1", "console.txt", "tab\t.txt"],
  ]
  const zip = createZip(names.map((name) => ({ name, blob: new Blob(["x"]), crc32: crc32("x") })))
  expect(Object.keys(readZip(Buffer.from(await zip.arrayBuffer())))).toEqual([
    "a.txt",
    "A (2).txt",
    "a (3).txt",
    "a (2) (2).txt",
    ".._up.txt",
    "file",
    "file (2)",
    ".env",
    ".env (2)",
    "gula 🍬.txt",
    "b",
    "b (2)",
    "b (3)",
    "_CON.txt",
    "_com1",
    "console.txt",
    "tab_.txt",
  ])
})

for (const [kind, origin] of [
  ["a secure page", ""],
  ["plain HTTP", INSECURE_ORIGIN],
] as const) {
  test(`all files can be saved at once on ${kind}`, async ({ browser }, info) => {
    const { host, guest } = await openPair(browser, origin)
    const contents = { "gula.txt": "manis", "empty.txt": "", "big.txt": "x".repeat(3_000_000) }
    const paths = Object.keys(contents).map((name) => info.outputPath(name))
    for (const [index, content] of Object.values(contents).entries()) await writeFile(paths[index] ?? "", content)
    const saveAll = guest.getByRole("button", { name: "Save all (ZIP)" })

    await receive(host, guest, paths.slice(0, 1))
    await expect(saveAll).toHaveCount(0)
    await receive(host, guest, paths)
    const download = guest.waitForEvent("download")
    await saveAll.click()
    expect((await download).suggestedFilename()).toBe("GulaDrop.zip")
    expect(readZip(await readFile(await (await download).path()))).toEqual({ ...contents, "gula (2).txt": "manis" })

    // Everything counts as saved, so leaving needs no second click.
    await host.goto("about:blank")
    await guest.getByRole("link", { name: "Connect again" }).click()
    await expect(statusOf(guest)).toHaveText("Waiting for the other device")
  })
}

test("received items can be removed one by one", async ({ browser }, info) => {
  const { host, guest } = await openPair(browser)
  const [first, second] = [info.outputPath("first.txt"), info.outputPath("second.txt")]
  await writeFile(first, "first")
  await writeFile(second, "second")
  const countStored = () =>
    guest.evaluate(async () => {
      let count = 0
      for await (const entry of (await navigator.storage.getDirectory()).values())
        if (entry.kind === "directory") for await (const _ of entry.keys()) count += 1
      return count
    })
  const onDisk = await storesOnDisk(guest)
  await receive(host, guest, [first, second])
  if (onDisk) expect(await countStored()).toBe(2)

  await click(guest, "Remove first.txt")
  await expect(guest.getByText("Not saved yet.", { exact: true })).toBeVisible()
  await click(guest, "Keep")
  await save(guest, "first.txt")
  await click(guest, "Remove first.txt")
  await expect(guest.getByText("Check that the download has finished.")).toBeVisible()
  await click(guest, "Remove")
  await expect(guest.getByRole("listitem")).toHaveCount(1)
  if (onDisk) await expect.poll(countStored).toBe(1)

  await receive(host, guest, [first])
  await click(host, "Write text")
  await host.getByLabel("Text to send").fill("gula")
  await click(host, "Send text")
  await expect(guest.getByRole("listitem")).toHaveCount(3)
  await click(guest, "Remove text")
  await expect(guest.getByRole("listitem")).toHaveCount(2)
  expect(await readFile(await save(guest, "second.txt"), "utf8")).toBe("second")
  expect(await readFile(await save(guest, "first.txt"), "utf8")).toBe("first")
})

test("a transfer shows its speed and the time left", async ({ browser }, info) => {
  const { host, guest } = await openPair(browser)
  await startLargeTransfer(host, guest, info.outputPath("big.bin"))
  for (const page of [host, guest]) await expect(page.getByText(/ [KMG]?B\/s, \d+ (sec|min) left/)).toBeVisible()
  await click(host, "Cancel")
})

test("the speed disappears when a transfer stalls", async ({ browser }, info) => {
  const { host, guest } = await openPair(browser)
  await guest.evaluate(() => {
    const send = RTCDataChannel.prototype.send as (data: unknown) => void
    document.addEventListener("stall", () => {
      RTCDataChannel.prototype.send = () => {}
    })
    document.addEventListener("resume", () => {
      RTCDataChannel.prototype.send = send as typeof RTCDataChannel.prototype.send
    })
  })
  await startLargeTransfer(host, guest, info.outputPath("big.bin"))
  const speed = host.getByText(/B\/s, \d+ (sec|min) left/)
  await expect(speed).toBeVisible()
  // The sender pauses once too much is unconfirmed.
  await guest.evaluate(() => document.dispatchEvent(new Event("stall")))
  await expect(speed).toHaveCount(0, { timeout: 20_000 })
  await expect(statusOf(host)).toHaveText("Sending 1 file")
  await guest.evaluate(() => document.dispatchEvent(new Event("resume")))
  await click(host, "Cancel")
})

test("the screen stays on only during a transfer", async ({ browser }, info) => {
  const { page: host, link } = await openHost(browser)
  const guest = await openPage(browser, "guest")
  await guest.addInitScript(() => {
    const log = (entry: string) => {
      document.documentElement.dataset.lock = `${document.documentElement.dataset.lock ?? ""}${entry} `
    }
    const request = async () => {
      log("on")
      return { release: async () => log("off") }
    }
    Object.defineProperty(navigator, "wakeLock", { value: { request }, configurable: true })
  })
  await guest.goto(link)
  await expect(statusOf(guest)).toHaveText("Ready to send", { timeout: 20_000 })
  await expect(guest.locator("html")).not.toHaveAttribute("data-lock")
  await startLargeTransfer(host, guest, info.outputPath("big.bin"))
  await expect(guest.locator("html")).toHaveAttribute("data-lock", "on ")
  await click(guest, "Cancel")
  await expect(guest.locator("html")).toHaveAttribute("data-lock", "on off ")
})

test("overlapping requests to keep the screen on are all released", async ({ browser }, info) => {
  const { host, guest } = await openPair(browser)
  await guest.evaluate(() => {
    const { dataset } = document.documentElement
    dataset.held = "0"
    const change = (by: number) => {
      dataset.held = String(Number(dataset.held) + by)
    }
    const request = async () => {
      await new Promise((resolve) => document.addEventListener("grant", resolve, { once: true }))
      change(1)
      return { release: async () => change(-1) }
    }
    Object.defineProperty(navigator, "wakeLock", { value: { request }, configurable: true })
  })
  await startLargeTransfer(host, guest, info.outputPath("big.bin"))
  await guest.evaluate(() => {
    document.dispatchEvent(new Event("visibilitychange"))
    document.dispatchEvent(new Event("grant"))
  })
  await expect(guest.locator("html")).toHaveAttribute("data-held", "2")
  await click(guest, "Cancel")
  await expect(guest.locator("html")).toHaveAttribute("data-held", "0")
})

test("a phone whose browser refuses to keep the screen on is told to", async ({ browser }, info) => {
  const { host, guest } = await openPair(browser, "", phone)
  await guest.evaluate(() => {
    const request = async () => {
      throw new DOMException("Low battery", "NotAllowedError")
    }
    Object.defineProperty(navigator, "wakeLock", { value: { request }, configurable: true })
  })
  await startLargeTransfer(host, guest, info.outputPath("big.bin"))
  await expect(guest.getByText("Keep the screen on and this page open until it is done.")).toBeVisible()
  await click(host, "Cancel")
})

test("a phone that cannot keep its screen on is told to", async ({ browser }, info) => {
  const { host, guest } = await openPair(browser, INSECURE_ORIGIN, phone)
  const advice = "Keep the screen on and this page open until it is done."
  await expect(guest.getByText(advice)).toHaveCount(0)
  await startLargeTransfer(host, guest, info.outputPath("big.bin"))
  await expect(guest.getByText(advice)).toBeVisible()
  await expect(host.getByText(advice)).toHaveCount(0)
  await click(host, "Cancel")
  await expect(guest.getByText(advice)).toHaveCount(0)
})

test("an offer larger than the free space brings a warning", async ({ browser }, info) => {
  const { host, guest } = await openPair(browser)
  test.skip(!(await storesOnDisk(guest)), "This browser keeps files in memory here")
  const path = info.outputPath("a.txt")
  await writeFile(path, "x".repeat(2000))
  const warning = guest.getByText("This device may not have enough room")
  const limit = (quota: number) =>
    guest.evaluate((quota) => {
      document.documentElement.dataset.checked = ""
      navigator.storage.estimate = async () => {
        // Later than the app's own reaction to the estimate
        setTimeout(() => {
          document.documentElement.dataset.checked = "yes"
        }, 200)
        return { quota, usage: 1000 }
      }
    }, quota)

  await limit(2024)
  await offerFiles(host, guest, [path])
  await expect(warning).toContainText("1 KB")
  await click(guest, "Decline")
  await limit(3000)
  await expect(statusOf(host)).toHaveText("The files were declined")
  await offerFiles(host, guest, [path])
  await expect(guest.locator("html")).toHaveAttribute("data-checked", "yes")
  await expect(warning).toHaveCount(0)
  await click(guest, "Accept")
  await expect(statusOf(host)).toHaveText("1 file sent")
})

test("the next file does not wait for the previous one to be confirmed", async ({ browser }, info) => {
  const { host, guest } = await openPair(browser)
  await guest.evaluate(() => {
    const send = RTCDataChannel.prototype.send as (data: unknown) => void
    const held: (() => void)[] = []
    RTCDataChannel.prototype.send = function (data: unknown) {
      if (typeof data === "string" && data.includes('"result"')) held.push(() => send.call(this, data))
      else send.call(this, data)
    }
    document.addEventListener("release", () => {
      for (const release of held) release()
    })
  })
  const paths = ["a.txt", "b.txt", "c.txt"].map((name) => info.outputPath(name))
  for (const path of paths) await writeFile(path, "gula")
  await offerFiles(host, guest, paths)
  await click(guest, "Accept")
  await expect(statusOf(guest)).toHaveText("3 files received")
  await expect(statusOf(host)).toHaveText("Sending 3 files")
  await guest.evaluate(() => document.dispatchEvent(new Event("release")))
  await expect(statusOf(host)).toHaveText("3 files sent")
})
