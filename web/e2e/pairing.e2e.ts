import { expect } from "@playwright/test"
import { createPairing, createSecret, secretFromHash } from "../src/transfer/pairing"
import { expectConnected, openHost, openPage, pairingLink, statusOf, test } from "./helpers"

const ALTERED = "Connecting was stopped"

test.describe("sealed messages", () => {
  const secret = createSecret()
  const pair = () => ({ host: createPairing(secret, "host"), guest: createPairing(secret, "guest") })

  test("open in order on the other side", () => {
    const { host, guest } = pair()
    expect(guest.open(host.seal("offer"))).toBe("offer")
    expect(guest.open(host.seal("candidate"))).toBe("candidate")
    expect(host.open(guest.seal("answer"))).toBe("answer")
  })

  test("are rejected when altered, reflected, replayed, or reordered", () => {
    const { host, guest } = pair()
    const first = host.seal("first")
    const second = host.seal("second")
    const altered = first.slice()
    altered[altered.length - 1] = (altered[altered.length - 1] ?? 0) ^ 1
    expect(() => guest.open(altered)).toThrow()
    expect(() => createPairing(secret, "host").open(first)).toThrow()
    expect(() => guest.open(second)).toThrow()
    expect(guest.open(first)).toBe("first")
    expect(() => guest.open(first)).toThrow()
  })

  test("are rejected under another secret", () => {
    expect(() => createPairing(createSecret(), "guest").open(pair().host.seal("offer"))).toThrow()
  })

  test("the room sent to the server does not reveal the secret", () => {
    const { host, guest } = pair()
    expect(host.room).toBe(guest.room)
    expect(host.room).not.toBe(secret)
    expect(secretFromHash(`#${secret}`)).toBe(secret)
  })
})

test("the page works within its content security policy", async ({ browser }) => {
  const page = await openPage(browser, "page")
  const violations: string[] = []
  await page.exposeFunction("reportViolation", (violation: string) => violations.push(violation))
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", ({ violatedDirective, blockedURI }) =>
      (globalThis as unknown as { reportViolation: (text: string) => void }).reportViolation(
        `${violatedDirective} ${blockedURI}`,
      ),
    )
  })
  const response = await page.goto("/")
  expect(response?.headers()["content-security-policy"]).toContain("default-src 'none'")
  const { link } = await openHost(browser)
  await page.goto("about:blank")
  await page.goto(link)
  await expectConnected(page)
  expect(violations).toEqual([])
})

test("the code appears only once the server knows it", async ({ browser }) => {
  const host = await openPage(browser, "host")
  let allow = () => {}
  const allowed = new Promise<void>((resolve) => {
    allow = resolve
  })
  await host.routeWebSocket(/\/ws\?/, async (socket) => {
    await allowed
    socket.connectToServer()
  })
  await host.goto("/")
  await expect(statusOf(host)).toHaveText("Connecting")
  await expect(host.getByRole("button", { name: "Copy link" })).toHaveCount(0)
  allow()
  const guest = await openPage(browser, "guest")
  await guest.goto(await pairingLink(host))
  await expectConnected(guest)
})

test("a full server says so and offers another try", async ({ browser }) => {
  const page = await openPage(browser, "host")
  let full = true
  await page.routeWebSocket(/\/ws\?/, (socket) => {
    if (full) void socket.close({ code: 4003 })
    else socket.connectToServer()
  })
  await page.goto("/")
  await expect(statusOf(page)).toHaveText("Too many codes are open")
  full = false
  await page.getByRole("link", { name: "Create a code on this device" }).click()
  await expect(page.getByRole("button", { name: "Copy link" })).toBeVisible()
})

test("the server never sees the secret or connection details", async ({ browser }) => {
  const traffic: string[] = []
  const guest = await openPage(browser, "guest")
  guest.on("request", (request) => traffic.push(request.url()))
  guest.on("websocket", (socket) => {
    traffic.push(socket.url())
    const record = ({ payload }: { payload: string | Buffer }) => traffic.push(payload.toString("latin1"))
    socket.on("framesent", record)
    socket.on("framereceived", record)
  })
  const { page, link } = await openHost(browser)
  await guest.goto(link)
  await expectConnected(page)

  const secret = secretFromHash(new URL(link).hash) ?? ""
  const seen = traffic.filter((entry) => !entry.includes("#")).join("\n")
  expect(traffic.length).toBeGreaterThan(4)
  expect(seen).not.toContain(secret)
  expect(seen).not.toMatch(/fingerprint|candidate|ice-ufrag/)
})

for (const [attack, tamper] of [
  ["alters", (message: Buffer) => Buffer.from(message.map((byte, index) => (index === 40 ? byte ^ 1 : byte)))],
  ["replaces", (message: Buffer) => Buffer.from(createPairing(createSecret(), "host").seal(message.toString("hex")))],
] as const) {
  test(`pairing stops when the server ${attack} a message`, async ({ browser }) => {
    const { link } = await openHost(browser)
    const guest = await (await browser.newContext()).newPage()
    await guest.routeWebSocket(/\/ws\?/, (socket) => {
      const server = socket.connectToServer()
      server.onMessage((message) => socket.send(typeof message === "string" ? message : tamper(message)))
    })
    await guest.goto(link)
    await expect(statusOf(guest)).toHaveText(ALTERED)
  })
}

test("pairing stops when the server reflects a message to its sender", async ({ browser }) => {
  const host = await (await browser.newContext()).newPage()
  await host.routeWebSocket(/\/ws\?/, (socket) => {
    const server = socket.connectToServer()
    server.onMessage((message) => {
      if (typeof message === "string") socket.send(message)
    })
    socket.onMessage((message) => socket.send(message))
  })
  await host.goto("/")
  const guest = await (await browser.newContext()).newPage()
  await guest.goto(await pairingLink(host))
  await expect(statusOf(host)).toHaveText(ALTERED)
})
