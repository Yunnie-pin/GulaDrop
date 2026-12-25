import { mkdir, readFile, writeFile } from "node:fs/promises"
import { dirname } from "node:path"
import { devices, expect, type Page, type TestInfo } from "@playwright/test"
import { createZip } from "../src/lib/zip"
import {
  click,
  INSECURE_ORIGIN,
  MEGABYTE,
  offerFiles,
  openPair,
  readZip,
  save,
  statusOf,
  test,
  writeEmptyFile,
} from "./helpers"

const { defaultBrowserType: _, ...phone } = devices["Pixel 7"]

async function writeFiles(info: TestInfo, names: string[]): Promise<string[]> {
  const paths = names.map((name) => info.outputPath(name))
  for (const [index, path] of paths.entries()) {
    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, `content of ${names[index]}`)
  }
  return paths
}

async function saveZip(page: Page, button: string): Promise<{ name: string; files: Record<string, string> }> {
  const download = page.waitForEvent("download")
  await click(page, button)
  const name = (await download).suggestedFilename()
  return { name, files: readZip(await readFile(await (await download).path())) }
}

test("the receiver can take only some of the files", async ({ browser }, info) => {
  const { host, guest } = await openPair(browser)
  await offerFiles(host, guest, await writeFiles(info, ["a.txt", "b.txt", "c.txt"]))
  await expect(guest.getByText("in total")).toBeVisible()
  for (const name of ["a.txt", "b.txt", "c.txt"]) await guest.getByRole("checkbox", { name }).uncheck()
  await expect(guest.getByText("No files chosen yet")).toBeVisible()
  await expect(guest.getByRole("button", { name: "Accept" })).toBeDisabled()
  for (const name of ["a.txt", "c.txt"]) await guest.getByRole("checkbox", { name }).check()
  await expect(guest.getByText("2 of 3 files, 32 B")).toBeVisible()
  await click(guest, "Accept 2 files")

  await expect(statusOf(host)).toHaveText("2 files sent")
  await expect(host.getByText("The other device skipped 1 file.")).toBeVisible()
  await expect(statusOf(guest)).toHaveText("2 files received")
  await expect(guest.getByRole("listitem")).toHaveCount(2)
  for (const name of ["a.txt", "c.txt"])
    expect(await readFile(await save(guest, name), "utf8")).toBe(`content of ${name}`)
})

test("a new offer starts with everything ticked", async ({ browser }, info) => {
  const { host, guest } = await openPair(browser)
  const paths = await writeFiles(info, ["a.txt", "b.txt"])
  await offerFiles(host, guest, paths)
  await guest.getByRole("checkbox", { name: "a.txt" }).uncheck()
  await click(host, "Cancel")
  await expect(statusOf(guest)).toHaveText("The other device canceled")
  await offerFiles(host, guest, paths)
  await expect(guest.getByRole("checkbox", { name: "a.txt" })).toBeChecked()
})

test("files added during a transfer go next", async ({ browser }, info) => {
  const { host, guest } = await openPair(browser)
  const [a = "", b = "", c = "", d = ""] = await writeFiles(info, ["a.txt", "b.txt", "c.txt", "d.txt"])
  await offerFiles(host, guest, [a])
  await host.getByLabel("Add files").setInputFiles([b, c])
  await host.getByLabel("Add files").setInputFiles([d])
  await expect(host.getByText("Sent once this is done.")).toBeVisible()
  await click(host, "Remove c.txt from the queue")
  await click(guest, "Accept")

  await expect(guest.getByRole("checkbox")).toHaveCount(2)
  await expect(statusOf(guest)).toHaveText("The laptop wants to send 2 files")
  await expect(host.getByRole("heading", { name: "Up next" })).toHaveCount(0)
  await click(guest, "Accept")
  await expect(statusOf(host)).toHaveText("2 files sent")
  await expect(guest.getByRole("link", { name: "Save" })).toHaveCount(3)
  for (const name of ["a.txt", "b.txt", "d.txt"])
    expect(await readFile(await save(guest, name), "utf8")).toBe(`content of ${name}`)
})

test("waiting files stay put when a transfer fails", async ({ browser }, info) => {
  const { host, guest } = await openPair(browser)
  const [a = "", b = ""] = await writeFiles(info, ["a.txt", "b.txt"])
  await offerFiles(host, guest, [a])
  await host.getByLabel("Add files").setInputFiles([b])
  await click(guest, "Decline")
  await expect(statusOf(host)).toHaveText("The files were declined")
  await expect(host.getByText("Not sent, because the previous transfer stopped.")).toBeVisible()
  await click(host, "Send now")
  await expect(statusOf(guest)).toHaveText("The laptop wants to send 1 file")
  await click(guest, "Accept")
  await expect(statusOf(host)).toHaveText("1 file sent")
})

test("on a phone, waiting files come before received ones", async ({ browser }, info) => {
  const { host, guest } = await openPair(browser, "", phone)
  const [a = "", b = ""] = await writeFiles(info, ["a.txt", "b.txt"])
  await offerFiles(guest, host, [a])
  await guest.getByLabel("Add files").setInputFiles([b])
  const top = async (name: string) => (await guest.getByRole("heading", { name }).boundingBox())?.y ?? 0
  expect(await top("Sending now")).toBeLessThan(await top("Up next"))
  expect(await top("Up next")).toBeLessThan(await top("From the laptop"))
})

test("the sender sees how far each file is", async ({ browser }, info) => {
  const { host, guest } = await openPair(browser)
  const [first = "", last = ""] = await writeFiles(info, ["first.txt", "last.txt"])
  const big = info.outputPath("big.bin")
  await writeEmptyFile(big, 300 * MEGABYTE)
  await offerFiles(host, guest, [first, big, last])
  await click(guest, "Accept")
  const rows = host.getByRole("listitem")
  await expect(rows.nth(1)).toContainText("MB of 300 MB")
  await expect(rows.nth(0)).toContainText("intact on the laptop")
  await expect(rows.nth(2)).toContainText("waiting")
  await click(host, "Cancel")
  await expect(host.getByRole("heading", { name: "Sending now" })).toHaveCount(0)
})

for (const [kind, origin] of [
  ["a secure page", ""],
  ["plain HTTP", INSECURE_ORIGIN],
] as const) {
  test(`a folder keeps its subfolders on ${kind}`, async ({ browser }, info) => {
    const { host, guest } = await openPair(browser, origin)
    // More files than fit in one part of an offer
    const names = ["trip/plan.txt", ...[...Array(60).keys()].map((day) => `trip/days/day ${day}/notes.txt`)]
    await writeFiles(info, names)
    const contents = Object.fromEntries(names.map((name) => [name, `content of ${name}`]))
    const sendFolder = async () => {
      await host.getByLabel("Choose a folder").setInputFiles(info.outputPath("trip"))
      await expect(statusOf(guest)).toHaveText("The laptop wants to send 61 files")
      await expect(guest.getByRole("listitem")).toHaveCount(1)
      await expect(guest.getByRole("listitem")).toContainText("Folder, 61 files")
      await click(guest, "Accept")
      await expect(statusOf(host)).toHaveText("61 files sent", { timeout: 20_000 })
    }
    await sendFolder()
    await expect(guest.getByRole("listitem")).toHaveCount(1)
    await expect(guest.getByRole("button", { name: "Save all (ZIP)" })).toHaveCount(0)
    expect(await saveZip(guest, "Save trip")).toEqual({ name: "trip.zip", files: contents })
    await expect(guest.getByText("Nothing left to save.")).toBeVisible()

    await sendFolder()
    const again = Object.fromEntries(names.map((name) => [name.replace("trip", "trip (2)"), contents[name]]))
    expect((await saveZip(guest, "Save all (ZIP)")).files).toEqual({ ...contents, ...again })
    await guest.getByRole("button", { name: "Remove trip" }).first().click()
    await click(guest, "Remove")
    await expect(guest.getByRole("listitem")).toHaveCount(1)
  })
}

test("a folder can be left out of an offer", async ({ browser }, info) => {
  const { host, guest } = await openPair(browser)
  const [blocker = "", single = ""] = await writeFiles(info, ["blocker.txt", "single.txt", "trip/a.txt", "trip/b.txt"])
  await offerFiles(host, guest, [blocker])
  await host.getByLabel("Choose a folder").setInputFiles(info.outputPath("trip"))
  await host.getByLabel("Add files").setInputFiles([single])
  await click(guest, "Accept")
  await guest.getByRole("checkbox", { name: "trip" }).uncheck()
  await click(guest, "Accept 1 file")
  await expect(host.getByText("The other device skipped 2 files.")).toBeVisible()
  await expect(guest.getByRole("link", { name: "Save" })).toHaveCount(2)
})

test("folders can be dropped, and unreadable ones are reported", async ({ browser }) => {
  const { host, guest } = await openPair(browser)
  // Pages cannot create a drop with a real folder in it, so this imitates what browsers hand over.
  await host.getByRole("region", { name: "Drop files or folders here" }).evaluate((area) => {
    const file = (name: string) => ({
      name,
      isDirectory: false,
      file: (done: (file: File) => void) => done(new File([name], name)),
    })
    const folder = (name: string, parts: object[][], broken = false) => ({
      name,
      isDirectory: true,
      createReader: () => {
        const left = [...parts]
        return {
          readEntries: (done: (entries: object[]) => void, fail: (error: Error) => void) =>
            broken ? fail(new Error("unreadable")) : done(left.shift() ?? []),
        }
      },
    })
    const entries = [
      folder("trip", [[file("a.txt"), folder("days", [[file("b.txt")]])], [file("c.txt")]]),
      folder("empty", []),
      folder("half", [[file("d.txt"), folder("locked", [], true)]]),
      file("e.txt"),
    ]
    const items = entries.map((entry) => ({
      kind: "file",
      webkitGetAsEntry: () => entry,
      getAsFile: () => new File([entry.name], entry.name),
    }))
    const event = new Event("drop", { bubbles: true, cancelable: true })
    Object.defineProperty(event, "dataTransfer", { value: { types: ["Files"], items } })
    area.dispatchEvent(event)
  })
  await expect(host.getByText("A folder was empty or could not be read")).toBeVisible()
  await expect(statusOf(guest)).toHaveText("The laptop wants to send 4 files")
  await expect(guest.getByRole("checkbox")).toHaveCount(2)
  await click(guest, "Accept")
  await expect(statusOf(host)).toHaveText("4 files sent")
  expect((await saveZip(guest, "Save all (ZIP)")).files).toEqual({
    "trip/a.txt": "a.txt",
    "trip/days/b.txt": "b.txt",
    "trip/c.txt": "c.txt",
    "e.txt": "e.txt",
  })
})

test("folder names in an archive are safe and stay apart", async () => {
  const entries = [
    { name: "trip", folder: "", item: 1 },
    { name: "a.txt", folder: "trip", item: 2 },
    { name: "A.txt", folder: "trip/x", item: 2 },
    { name: "a.txt", folder: "Trip", item: 3 },
    { name: "a.txt", folder: "../..", item: 4 },
    { name: "a.txt", folder: "v1.2/con", item: 5 },
    { name: "a.txt", folder: "v1.2", item: 6 },
  ]
  // The checksum of an empty file is 0.
  const zip = createZip(entries.map((entry) => ({ ...entry, blob: new Blob([]), crc32: 0 })))
  expect(Object.keys(readZip(Buffer.from(await zip.arrayBuffer())))).toEqual([
    "trip",
    "trip (2)/a.txt",
    "trip (2)/x/A.txt",
    "Trip (3)/a.txt",
    "file/file/a.txt",
    "v1.2/_con/a.txt",
    "v1 (2).2/a.txt",
  ])
})
