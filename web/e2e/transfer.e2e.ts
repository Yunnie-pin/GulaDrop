import { randomFillSync } from "node:crypto"
import { writeFile } from "node:fs/promises"
import { expect, type Page } from "@playwright/test"
import {
  click,
  copiedBy,
  INSECURE_ORIGIN,
  MEGABYTE,
  offerFiles,
  openPair,
  save,
  sha256,
  startLargeTransfer,
  statusOf,
  storesOnDisk,
  test,
} from "./helpers"

const LEFT = "The other device disconnected"

for (const [kind, origin] of [
  ["over a secure page", ""],
  ["over plain HTTP", INSECURE_ORIGIN],
] as const) {
  test(`a 100 MB file sent ${kind} arrives with the same hash`, async ({ browser }, info) => {
    const path = info.outputPath("large.bin")
    await writeFile(path, randomFillSync(Buffer.alloc(100 * MEGABYTE)))
    const { host, guest } = await openPair(browser, origin)
    await offerFiles(host, guest, [path])
    await click(guest, "Accept")
    await expect(statusOf(guest)).toHaveText("1 file received", { timeout: 45_000 })
    await expect(statusOf(host)).toHaveText("1 file sent")

    const onDisk = await storesOnDisk(guest)
    const stored = await guest.evaluate(async (onDisk) => {
      if (!onDisk) return 0
      let count = 0
      for await (const entry of (await navigator.storage.getDirectory()).values()) {
        if (entry.kind === "directory") for await (const _ of entry.keys()) count += 1
      }
      return count
    }, onDisk)
    expect(stored).toBe(onDisk ? 1 : 0)
    expect(await sha256(await save(guest, "large.bin"))).toBe(await sha256(path))
  })
}

test("several files arrive in one transfer, and more can follow", async ({ browser }, info) => {
  const { host, guest } = await openPair(browser)
  const contents = {
    "empty.txt": "",
    "gula manis.txt": "gula",
    "photo.bin": "x".repeat(3 * MEGABYTE),
    "last.txt": "end",
  }
  const paths = Object.fromEntries(Object.keys(contents).map((name) => [name, info.outputPath(name)]))
  for (const [name, content] of Object.entries(contents)) await writeFile(paths[name] ?? "", content)
  const { "last.txt": last = "", ...batch } = paths

  await offerFiles(host, guest, Object.values(batch))
  await expect(guest.getByRole("listitem")).toHaveText(["empty.txt0 B", "gula manis.txt4 B", "photo.bin3 MB"])
  await click(guest, "Accept")
  await expect(statusOf(host)).toHaveText("3 files sent")
  await offerFiles(host, guest, [last])
  await click(guest, "Accept")
  await expect(statusOf(host)).toHaveText("1 file sent")

  for (const [name, path] of Object.entries(paths)) {
    expect(await sha256(await save(guest, name))).toBe(await sha256(path))
  }
})

test("both devices can send at the same time", async ({ browser }, info) => {
  const { host, guest } = await openPair(browser)
  const [fromHost, fromGuest] = [info.outputPath("host.bin"), info.outputPath("guest.bin")]
  await writeFile(fromHost, randomFillSync(Buffer.alloc(100 * MEGABYTE)))
  await writeFile(fromGuest, randomFillSync(Buffer.alloc(30 * MEGABYTE)))

  await offerFiles(host, guest, [fromHost])
  await click(guest, "Accept")
  await offerFiles(guest, host, [fromGuest])
  await click(host, "Accept")
  await expect(host.getByRole("progressbar")).toHaveCount(2)
  await expect(guest.getByRole("link", { name: "Save host.bin" })).toBeVisible({ timeout: 30_000 })
  await expect(host.getByRole("link", { name: "Save guest.bin" })).toBeVisible({ timeout: 30_000 })
  expect(await sha256(await save(guest, "host.bin"))).toBe(await sha256(fromHost))
  expect(await sha256(await save(host, "guest.bin"))).toBe(await sha256(fromGuest))
})

test("canceling one direction leaves the other running", async ({ browser }, info) => {
  test.slow()
  const { host, guest } = await openPair(browser)
  await startLargeTransfer(host, guest, info.outputPath("big.bin"))
  const path = info.outputPath("small.txt")
  await writeFile(path, "small")
  await offerFiles(guest, host, [path])
  await host.getByRole("button", { name: "Decline" }).click()
  await expect(statusOf(guest)).toHaveText("Receiving 1 file")
  await expect(guest.getByRole("link", { name: "Save big.bin" })).toBeVisible({ timeout: 120_000 })
})

for (const [kind, origin] of [
  ["a secure page", ""],
  ["plain HTTP", INSECURE_ORIGIN],
] as const) {
  test(`text goes both ways and can be copied on ${kind}`, async ({ browser }) => {
    const { host, guest } = await openPair(browser, origin)
    const text = "Jl. Kaliurang km 5\n<b>rumah</b> 🍬"
    const write = async (page: Page, value: string) => {
      await click(page, "Write text")
      await page.getByLabel("Text to send").fill(value)
      await click(page, "Send text")
      await expect(statusOf(page)).toHaveText("Text sent")
    }
    await write(host, text)
    await expect(statusOf(guest)).toHaveText("Text received")
    expect(await copiedBy(guest, () => click(guest, "Copy"))).toBe(text)
    await expect(guest.getByRole("button", { name: "Copied" })).toBeVisible()
    await write(guest, "ok")
    await expect(host.getByRole("listitem")).toContainText("ok")
  })
}

test("a draft survives an incoming offer", async ({ browser }, info) => {
  const path = info.outputPath("a.txt")
  await writeFile(path, "a")
  const { host, guest } = await openPair(browser)
  await click(guest, "Write text")
  await guest.getByLabel("Text to send").fill("half a thought")
  await offerFiles(host, guest, [path])
  await click(guest, "Decline")
  await expect(guest.getByLabel("Text to send")).toHaveValue("half a thought")
})

test("large files only bring a warning when they stay in memory", async ({ browser }, info) => {
  const path = info.outputPath("huge.bin")
  await writeFile(path, "huge")
  for (const origin of ["", INSECURE_ORIGIN]) {
    const { host, guest } = await openPair(browser, origin)
    // The offer only carries the size, and choosing a real 600 MB file can stall WebKit.
    await host.evaluate((size) => Object.defineProperty(File.prototype, "size", { value: size }), 600 * MEGABYTE)
    await offerFiles(host, guest, [path])
    await expect(guest.getByText("600 MB in total")).toBeVisible()
    await expect(guest.getByText("your browser may keep it in memory")).toHaveCount((await storesOnDisk(guest)) ? 0 : 1)
  }
})

test("nothing is sent when the other device declines", async ({ browser }, info) => {
  const path = info.outputPath("no.txt")
  await writeFile(path, "no")
  const { host, guest } = await openPair(browser)
  await offerFiles(host, guest, [path])
  await click(guest, "Decline")
  await expect(statusOf(host)).toHaveText("The files were declined")
  await expect(guest.getByRole("link", { name: "Save" })).toHaveCount(0)
})

test("an offer can be withdrawn before it is accepted", async ({ browser }, info) => {
  const path = info.outputPath("wait.txt")
  await writeFile(path, "wait")
  const { host, guest } = await openPair(browser)
  await offerFiles(host, guest, [path])
  await click(host, "Cancel")
  await expect(statusOf(guest)).toHaveText("The other device canceled")
  await expect(guest.getByRole("button", { name: "Accept" })).toBeHidden()
})

for (const canceler of ["host", "guest"] as const) {
  test(`the ${canceler} can cancel midway and then transfer again`, async ({ browser }, info) => {
    const pages = await openPair(browser)
    const { host, guest } = pages
    await startLargeTransfer(host, guest, info.outputPath("big.bin"))
    await click(pages[canceler], "Cancel")
    await expect(statusOf(pages[canceler])).toHaveText("Canceled")
    await expect(statusOf(canceler === "host" ? guest : host)).toHaveText("The other device canceled")

    const path = info.outputPath("after.txt")
    await writeFile(path, "after")
    await offerFiles(host, guest, [path])
    await click(guest, "Accept")
    await expect(statusOf(guest)).toHaveText("1 file received")
    await expect(guest.getByRole("link", { name: "Save" })).toHaveCount(1)
    expect(await sha256(await save(guest, "after.txt"))).toBe(await sha256(path))
  })
}

test("files that arrived can still be saved after the other device leaves", async ({ browser }, info) => {
  const path = info.outputPath("kept.txt")
  await writeFile(path, "kept")
  const { host, guest } = await openPair(browser)
  await offerFiles(host, guest, [path])
  await click(guest, "Accept")
  await expect(statusOf(guest)).toHaveText("1 file received")
  await startLargeTransfer(host, guest, info.outputPath("big.bin"))
  await host.goto("about:blank")
  await expect(statusOf(guest)).toHaveText(LEFT, { timeout: 3_000 })
  expect(await sha256(await save(guest, "kept.txt"))).toBe(await sha256(path))
  await guest.getByRole("link", { name: "Connect again" }).click()
  await expect(statusOf(guest)).toHaveText("Waiting for the other device")
})

test("unsaved files are not lost without a warning", async ({ browser }, info) => {
  const path = info.outputPath("unsaved.txt")
  await writeFile(path, "unsaved")
  const { host, guest } = await openPair(browser)
  const dialogs: string[] = []
  guest.on("dialog", (dialog) => {
    dialogs.push(dialog.type())
    void dialog.dismiss()
  })
  for (const count of [1, 2]) {
    await offerFiles(host, guest, [path])
    await click(guest, "Accept")
    await expect(guest.getByRole("link", { name: "Save unsaved.txt" })).toHaveCount(count)
    await expect(host.getByLabel("Choose files")).toBeEnabled()
  }

  await guest.close({ runBeforeUnload: true })
  await expect.poll(() => dialogs).toEqual(["beforeunload"])
  await expect(statusOf(guest)).toHaveText("1 file received")

  await host.goto("about:blank")
  await expect(statusOf(guest)).toHaveText(LEFT)
  await guest.getByRole("link", { name: "Connect again" }).click()
  await expect(guest.getByText("2 files are not saved yet")).toBeVisible()
  const download = guest.waitForEvent("download")
  await guest.getByRole("link", { name: "Save unsaved.txt" }).first().click()
  await download
  await expect(guest.getByText("1 file is not saved yet")).toBeVisible()

  const opened = guest.context().waitForEvent("page")
  await guest.getByRole("link", { name: "Discard and connect" }).click({ modifiers: ["ControlOrMeta"] })
  await (await opened).close()
  await expect(guest.getByRole("link", { name: "Save unsaved.txt" })).toHaveCount(2)

  await guest.getByRole("link", { name: "Discard and connect" }).click()
  await expect(statusOf(guest)).toHaveText("Waiting for the other device")
  expect(dialogs).toEqual(["beforeunload"])
})

test("text only counts as sent once the other device confirms it", async ({ browser }, info) => {
  const path = info.outputPath("a.txt")
  await writeFile(path, "a")
  const { host, guest } = await openPair(browser)
  await guest.evaluate(() => {
    const send = RTCDataChannel.prototype.send as (data: unknown) => void
    const held: (() => void)[] = []
    RTCDataChannel.prototype.send = function (data: unknown) {
      held.push(() => send.call(this, data))
    }
    document.addEventListener("release", () => {
      for (const release of held.splice(0)) release()
    })
  })
  const release = () => guest.evaluate(() => document.dispatchEvent(new Event("release")))
  const sendText = async () => {
    await click(host, "Write text")
    await host.getByLabel("Text to send").fill("gula")
    await click(host, "Send text")
    await expect(statusOf(guest)).toHaveText("Text received")
    await expect(statusOf(host)).toHaveText("Sending text")
  }
  await sendText()
  await release()
  await expect(statusOf(host)).toHaveText("Text sent")

  // A late confirmation does not replace what happened since.
  await sendText()
  await offerFiles(host, guest, [path])
  await click(host, "Cancel")
  await expect(statusOf(host)).toHaveText("Canceled")
  await expect(statusOf(guest)).toHaveText("The other device canceled")
  await guest.getByLabel("Choose files").setInputFiles([path])
  await expect(statusOf(guest)).toHaveText("Waiting for approval")
  await release()
  await click(host, "Decline")
  await expect(statusOf(host)).toHaveText("Canceled")
})

test("a crashed page is reported as interrupted, then disconnected", async ({ browser, browserName }) => {
  test.skip(browserName !== "chromium", "Only Chromium can crash a page on command")
  const { host, guest } = await openPair(browser)
  const session = await guest.context().newCDPSession(guest)
  void session.send("Page.crash").catch(() => {})
  await expect(statusOf(host)).toHaveText("Connection interrupted", { timeout: 15_000 })
  await expect(statusOf(host)).toHaveText(LEFT, { timeout: 40_000 })
})

test("files left by a closed tab are removed, files of an open tab are kept", async ({ browser }) => {
  const context = await browser.newContext()
  const countSessions = (page: Page) =>
    page.evaluate(async () => {
      let count = 0
      for await (const _ of (await navigator.storage.getDirectory()).keys()) count += 1
      return count
    })
  const open = async () => {
    const page = await context.newPage()
    await page.goto("/")
    return page
  }
  const first = await open()
  test.skip(!(await storesOnDisk(first)), "This browser keeps files in memory here")
  await expect.poll(() => countSessions(first)).toBe(1)
  const second = await open()
  await expect.poll(() => countSessions(second)).toBe(2)
  await first.close()
  // A closed tab can hold its lock a little longer, and files are only cleaned up when a page opens.
  await expect.poll(() => second.evaluate(async () => (await navigator.locks.query()).held?.length)).toBe(1)
  const third = await open()
  await expect.poll(() => countSessions(third)).toBe(2)
})

test("a link works for one pair only", async ({ browser }) => {
  const { link } = await openPair(browser)
  const third = await (await browser.newContext()).newPage()
  await third.goto(link)
  await expect(statusOf(third)).toHaveText("This code no longer works")
  await third.getByRole("link", { name: "Create a code on this device" }).click()
  await expect(statusOf(third)).toHaveText("Waiting for the other device")
})
