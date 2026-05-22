import { assert, describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"

import { createSystemService } from "./service.js"

describe("system service", () => {
  it("returns process health without probing dependencies", () => {
    const service = createSystemService({
      checkDatabase: async () => {
        throw new Error("health should not check readiness dependencies")
      },
    })

    expect(service.getHealth()).toEqual({
      ok: true,
      service: "api",
    })
  })

  it("returns ready when dependencies are available", async () => {
    const service = createSystemService({
      checkDatabase: async () => ({ ok: true }),
    })

    await expect(service.getReadiness()).resolves.toEqual({
      database: {
        ok: true,
      },
      ok: true,
    })
  })

  it.effect("returns readiness through the Effect API", () =>
    Effect.gen(function* () {
      const service = createSystemService({
        checkDatabase: async () => ({ ok: true }),
      })

      const readiness = yield* service.getReadinessEffect()

      assert.deepStrictEqual(readiness, {
        database: {
          ok: true,
        },
        ok: true,
      })
    })
  )

  it("reports unavailable dependencies without throwing", async () => {
    const service = createSystemService({
      checkDatabase: async () => ({
        error: "raw database connection details",
        ok: false,
      }),
    })

    await expect(service.getReadiness()).resolves.toEqual({
      database: {
        error: "Database dependency is unavailable.",
        ok: false,
      },
      ok: false,
    })
  })

  it("normalizes thrown readiness errors into dependency reports", async () => {
    const errorService = createSystemService({
      checkDatabase: async () => {
        throw new Error("connection refused")
      },
    })
    const unknownErrorService = createSystemService({
      checkDatabase: async () => {
        throw "connection refused"
      },
    })

    await expect(errorService.getReadiness()).resolves.toEqual({
      database: {
        error: "Database dependency is unavailable.",
        ok: false,
      },
      ok: false,
    })
    await expect(unknownErrorService.getReadiness()).resolves.toEqual({
      database: {
        error: "Database dependency is unavailable.",
        ok: false,
      },
      ok: false,
    })
  })
})
