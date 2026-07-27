import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"

import { assert, describe, it } from "@effect/vitest"

import { withPortlessRegistrationLock } from "./portless-registration.js"

type Route = {
  hostname: string
  pid: number
  port: number
}

describe("withPortlessRegistrationLock", () => {
  it("reproduces the lost-route race and serializes route registry updates", async () => {
    const stateDir = await fs.mkdtemp(path.join(os.tmpdir(), "harness-portless-race-"))
    const routesPath = path.join(stateDir, "routes.json")
    const routes = [
      { hostname: "app.test.localhost", pid: 101, port: 4101 },
      { hostname: "api.test.localhost", pid: 102, port: 4102 },
    ]
    const bothRead = createBarrier(2)

    await fs.writeFile(routesPath, "[]\n")
    await Promise.all(
      routes.map((route) =>
        updateRoutes(routesPath, route, async () => {
          await bothRead()
        })
      )
    )

    assert.lengthOf(await readRoutes(routesPath), 1)

    await fs.writeFile(routesPath, "[]\n")
    let activeWriters = 0
    let peakWriters = 0

    await Promise.all(
      routes.map((route) =>
        withPortlessRegistrationLock({ stateDir }, async () => {
          activeWriters += 1
          peakWriters = Math.max(peakWriters, activeWriters)

          try {
            await updateRoutes(routesPath, route, () => delay(25))
          } finally {
            activeWriters -= 1
          }
        })
      )
    )

    assert.strictEqual(peakWriters, 1)
    assert.deepEqual((await readRoutes(routesPath)).map((route) => route.hostname).sort(), [
      "api.test.localhost",
      "app.test.localhost",
    ])
  })

  it("recovers a registration lock whose owner no longer exists", async () => {
    const stateDir = await fs.mkdtemp(path.join(os.tmpdir(), "harness-portless-stale-"))
    const lockPath = path.join(stateDir, "harness-registration.lock")

    await fs.mkdir(lockPath)
    await fs.writeFile(
      path.join(lockPath, "owner.json"),
      `${JSON.stringify({ pid: 2_147_483_647, token: "abandoned" })}\n`
    )

    let ran = false
    await withPortlessRegistrationLock({ stateDir, timeoutMs: 500 }, async () => {
      ran = true
    })

    assert.isTrue(ran)
    const lockExists = await fs.access(lockPath).then(
      () => true,
      () => false
    )
    assert.isFalse(lockExists)
  })
})

async function updateRoutes(
  routesPath: string,
  route: Route,
  afterRead: () => Promise<void>
): Promise<void> {
  const current = await readRoutes(routesPath)
  await afterRead()
  await fs.writeFile(routesPath, `${JSON.stringify([...current, route], null, 2)}\n`)
}

async function readRoutes(routesPath: string): Promise<Route[]> {
  const value: unknown = JSON.parse(await fs.readFile(routesPath, "utf8"))

  if (!Array.isArray(value) || !value.every(isRoute)) {
    throw new Error(`Expected ${routesPath} to contain a route array.`)
  }

  return value
}

function isRoute(value: unknown): value is Route {
  return (
    typeof value === "object" &&
    value !== null &&
    "hostname" in value &&
    typeof value.hostname === "string" &&
    "pid" in value &&
    typeof value.pid === "number" &&
    "port" in value &&
    typeof value.port === "number"
  )
}

function createBarrier(participants: number): () => Promise<void> {
  let arrived = 0
  let release: (() => void) | undefined
  const ready = new Promise<void>((resolve) => {
    release = resolve
  })

  return async () => {
    arrived += 1

    if (arrived === participants) {
      release?.()
    }

    await ready
  }
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds)
  })
}
