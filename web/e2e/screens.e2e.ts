import { writeFile } from "node:fs/promises"
import { devices, expect, type Page } from "@playwright/test"
import { click, INSECURE_ORIGIN, offerFiles, openPage, openPair, pairingLink, save, statusOf, test } from "./helpers"

const { defaultBrowserType: _, ...phone } = devices["Pixel 7"]

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
)

async function receive(host: Page, guest: Page, paths: string[]): Promise<void> {
  await offerFiles(host, guest, paths)
  await click(guest, "Accept")
  await expect(guest.getByRole("listitem")).toHaveCount(paths.length)
}

// Stands in for the phone's share menu and records what it is given.
const fakeShareMenu = (page: Page, outcome: "shared" | "AbortError" | "NotAllowedError") =>
  page.addInitScript((outcome) => {
    Object.defineProperty(navigator, "canShare", { value: () => true, configurable: true })
    const share = async ({ files }: { files: File[] }) => {
      const [file] = files
      document.documentElement.dataset.shared = `${file?.name} ${file?.type} ${file?.size}`
      if (outcome !== "shared") throw new DOMException("", outcome)
    }
    Object.defineProperty(navigator, "share", { value: share, configurable: true })
  }, outcome)

async function openPairWithShareMenu(
  ...[browser, outcome]: [Parameters<typeof openPage>[0], "shared" | "AbortError" | "NotAllowedError"]
) {
  const host = await openPage(browser, "host")
  await host.goto("/")
  const guest = await openPage(browser, "guest", phone)
  await fakeShareMenu(guest, outcome)
  await guest.goto(await pairingLink(host))
  await expect(statusOf(guest)).toHaveText("Ready to send", { timeout: 20_000 })
  return { host, guest }
}

test("the code shows how long it still works, and can be replaced", async ({ browser }) => {
  const page = await openPage(browser, "host")
  await page.clock.install()
  await page.goto("/")
  const timer = page.getByRole("timer")
  await expect(timer).toHaveText(/^Works for (10:00|9:5\d) more$/)
  const link = await pairingLink(page)
  await page.clock.fastForward("01:30")
  await expect(timer).toHaveText(/^Works for 8:[23]\d more$/)
  await page.clock.fastForward("20:00")
  await expect(timer).toHaveText("Works for 0:00 more")

  await page.getByRole("link", { name: "New code" }).click()
  await expect(timer).toHaveText(/^Works for (10:00|9:5\d) more$/)
  expect(await pairingLink(page)).not.toBe(link)
})

for (const [kind, origin] of [
  ["a secure page", ""],
  ["plain HTTP", INSECURE_ORIGIN],
] as const) {
  test(`received pictures are shown on ${kind}`, async ({ browser }, info) => {
    const { host, guest } = await openPair(browser, origin)
    const [picture, damaged, text] = ["foto.PNG", "rusak.jpg", "catatan.txt"].map((name) => info.outputPath(name))
    await writeFile(picture ?? "", PNG)
    await writeFile(damaged ?? "", "not a picture")
    await writeFile(text ?? "", "gula")
    await receive(host, guest, [picture ?? "", damaged ?? "", text ?? ""])
    const shown = guest.getByRole("listitem").locator("img")
    // The damaged one falls back to an icon.
    await expect(shown).toHaveCount(1)
    await expect.poll(() => shown.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1)
    await expect(guest.getByRole("listitem").filter({ has: guest.locator("img") })).toContainText("foto.PNG")
  })
}

test("a phone can share a received file, which then counts as saved", async ({ browser }, info) => {
  const { host, guest } = await openPairWithShareMenu(browser, "shared")
  const [picture, text] = [info.outputPath("foto.png"), info.outputPath("catatan.txt")]
  await writeFile(picture, PNG)
  await writeFile(text, "gula")
  await receive(host, guest, [picture, text])
  await expect(guest.getByText("Everything is intact. 2 not saved yet.")).toBeVisible()
  await click(guest, "Share foto.png")
  await expect(guest.locator("html")).toHaveAttribute("data-shared", `foto.png image/png ${PNG.length}`)
  await expect(guest.getByRole("listitem").filter({ hasText: "foto.png" })).toContainText("saved")
  await expect(guest.getByText("Everything is intact. 1 not saved yet.")).toBeVisible()
  await save(guest, "catatan.txt")
  await expect(guest.getByText("Everything is intact. Nothing left to save.")).toBeVisible()
  expect(await guest.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
})

for (const [outcome, detail, offered] of [
  ["AbortError", "4 B, intact", 1],
  ["NotAllowedError", "This cannot be shared. Save it instead.", 0],
] as const) {
  test(`sharing that ends with ${outcome} leaves the file unsaved`, async ({ browser }, info) => {
    const { host, guest } = await openPairWithShareMenu(browser, outcome)
    const path = info.outputPath("catatan.txt")
    await writeFile(path, "gula")
    await receive(host, guest, [path])
    await click(guest, "Share catatan.txt")
    await expect(guest.locator("html")).toHaveAttribute("data-shared", "catatan.txt text/plain 4")
    await expect(guest.getByRole("listitem")).toContainText(detail)
    await expect(guest.getByRole("button", { name: "Share catatan.txt" })).toHaveCount(offered)
    await expect(guest.getByText("Everything is intact. 1 not saved yet.")).toBeVisible()
    await save(guest, "catatan.txt")
    await expect(guest.getByRole("listitem")).toContainText("4 B, saved")
  })
}

test("a file name cannot break the list of received files", async ({ browser }, info) => {
  const { host, guest } = await openPair(browser)
  const paths = ["constructor", "__proto__", "foto.toString"].map((name) => info.outputPath(name))
  for (const path of paths) await writeFile(path, "gula")
  await receive(host, guest, paths)
  await expect(statusOf(guest)).toHaveText("3 files received")
})
