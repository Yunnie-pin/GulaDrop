import { writeFile } from "node:fs/promises"
import { devices, expect, type Page } from "@playwright/test"
import { click, INSECURE_ORIGIN, offerFiles, openPair, statusOf, test } from "./helpers"

const { defaultBrowserType: _, ...phone } = devices["Pixel 7"]

const expectNoSidewaysScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)

test("the language follows the browser, can be switched, and is remembered", async ({ browser }) => {
  const page = await (await browser.newContext({ locale: "id-ID" })).newPage()
  await page.goto("/")
  await expect(statusOf(page)).toHaveText("Menunggu perangkat lain")
  await expect(page.locator("html")).toHaveAttribute("lang", "id")
  await click(page, "en")
  await expect(statusOf(page)).toHaveText("Waiting for the other device")
  await page.reload()
  await expect(statusOf(page)).toHaveText("Waiting for the other device")
})

test("dark mode follows the system, can be switched, and is remembered", async ({ browser }) => {
  const page = await (await browser.newContext({ colorScheme: "dark" })).newPage()
  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  await page.goto("/")
  expect(await background()).toBe("rgb(33, 16, 74)")
  await click(page, "Switch to light mode")
  expect(await background()).toBe("rgb(255, 179, 207)")
  await page.reload()
  expect(await background()).toBe("rgb(255, 179, 207)")
})

test("switching language mid-connection keeps the connection", async ({ browser }) => {
  const { host } = await openPair(browser)
  await click(host, "id")
  await expect(statusOf(host)).toHaveText("Siap mengirim")
})

test("a phone is recognized, and every screen fits its width", async ({ browser }, info) => {
  const name = `${"nama-file-yang-sangat-panjang-".repeat(6)}.txt`
  const path = info.outputPath("long.txt")
  await writeFile(path, "x")
  const { host, guest } = await openPair(browser, "", phone)
  await expect(host.getByText("Connected to the phone").first()).toBeVisible()
  await expect(guest.getByText("Connected to the laptop").last()).toBeVisible()
  await expectNoSidewaysScroll(guest)

  await host.getByLabel("Choose files").setInputFiles({ name, mimeType: "text/plain", buffer: Buffer.from("x") })
  await expect(statusOf(guest)).toHaveText("The laptop wants to send 1 file")
  await expectNoSidewaysScroll(guest)
  await click(guest, "Accept")
  await expect(statusOf(guest)).toHaveText("1 file received")
  await expectNoSidewaysScroll(guest)
  await click(host, "Write text")
  await host.getByLabel("Text to send").fill("x".repeat(500))
  await click(host, "Send text")
  await expect(statusOf(guest)).toHaveText("Text received")
  await expectNoSidewaysScroll(guest)
  await click(guest, "Write text")
  await expectNoSidewaysScroll(guest)
  await click(guest, "Back")
  await offerFiles(guest, host, [path])
})

test("a browser without WebRTC is told so", async ({ page }) => {
  await page.addInitScript(() => Reflect.deleteProperty(globalThis, "RTCPeerConnection"))
  await page.goto("/")
  await expect(statusOf(page)).toHaveText("This browser is not supported")
})

test("a code made on localhost comes with a warning", async ({ page }) => {
  const warning = page.getByText("This code only works on this computer")
  await page.goto("/")
  await expect(warning).toContainText("http://192.168.1.5:4180")
  await page.goto(INSECURE_ORIGIN)
  await expect(statusOf(page)).toHaveText("Waiting for the other device")
  await expect(warning).toHaveCount(0)
})

test("an unreadable folder is explained until the next drop", async ({ browser }) => {
  const { host, guest } = await openPair(browser)
  const drop = async (names: string[]) => {
    const data = await host.evaluateHandle((names) => {
      // An item named "folder" stands in for a folder that cannot be opened.
      DataTransferItem.prototype.webkitGetAsEntry = function () {
        return { isDirectory: this.getAsFile()?.name === "folder" } as FileSystemEntry
      }
      const transfer = new DataTransfer()
      for (const name of names) transfer.items.add(new File(["gula"], name))
      return transfer
    }, names)
    await host.getByRole("region", { name: "Drop files or folders here" }).dispatchEvent("drop", { dataTransfer: data })
  }
  const explanation = host.getByText("A folder was empty or could not be read")

  await drop(["folder"])
  await expect(explanation).toBeVisible()
  await expect(statusOf(host)).toHaveText("Ready to send")
  await drop(["folder", "beside.txt"])
  await expect(explanation).toBeVisible()
  await expect(guest.getByRole("listitem")).toHaveText(["beside.txt4 B"])
  await click(guest, "Decline")
  await drop(["alone.txt"])
  await expect(explanation).toHaveCount(0)
})

test("files can be dropped onto the page", async ({ browser }) => {
  const { host, guest } = await openPair(browser)
  const data = await host.evaluateHandle(() => {
    const transfer = new DataTransfer()
    transfer.items.add(new File(["gula"], "dropped.txt"))
    return transfer
  })
  await host.getByRole("region", { name: "Drop files or folders here" }).dispatchEvent("drop", { dataTransfer: data })
  await click(guest, "Accept")
  await expect(guest.getByRole("link", { name: "Save dropped.txt" })).toBeVisible()
})
