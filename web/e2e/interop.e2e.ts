import { randomFillSync } from "node:crypto"
import { writeFile } from "node:fs/promises"
import { expect, test } from "@playwright/test"
import { click, MEGABYTE, offerFiles, openPair, save, sha256, statusOf } from "./helpers"

test("Chromium and another browser exchange files both ways", async ({
  browser,
  browserName,
  playwright,
  baseURL,
}, info) => {
  test.skip(browserName === "chromium", "Covered by the other browsers")
  const chromium = await playwright.chromium.launch()
  try {
    const { host, guest } = await openPair(chromium, baseURL, undefined, browser)
    for (const [from, to, name] of [
      [host, guest, "from-chromium.bin"],
      [guest, host, "to-chromium.bin"],
    ] as const) {
      const path = info.outputPath(name)
      await writeFile(path, randomFillSync(Buffer.alloc(20 * MEGABYTE)))
      await offerFiles(from, to, [path])
      await click(to, "Accept")
      await expect(statusOf(from)).toHaveText("1 file sent", { timeout: 30_000 })
      expect(await sha256(await save(to, name))).toBe(await sha256(path))
    }
  } finally {
    await chromium.close()
  }
})
