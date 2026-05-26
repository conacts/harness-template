import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { createConnectorsService } from "./service.js"
import { createMemoryConnectorsRepository } from "./repository.js"

describe("createConnectorsService", () => {
  it.effect("returns a health result for the package", () =>
    Effect.gen(function* () {
      const service = createConnectorsService()
      const result = yield* service.checkHealthEffect()

      assert.deepStrictEqual(result, {
        ok: true,
        packageName: "@repo/connectors",
      })
    })
  )

  it.effect("creates and lists starter records through one repository instance", () =>
    Effect.gen(function* () {
      const repository = createMemoryConnectorsRepository()
      const service = createConnectorsService({
        createId: () => "connectors_1",
        getRepository: () => repository,
        now: () => new Date("2026-01-01T00:00:00.000Z"),
      })
      const created = yield* service.createConnectorsRecordEffect({
        name: "Connectors",
      })
      const records = yield* service.listConnectorsRecordsEffect()

      assert.strictEqual(created.id, "connectors_1")
      assert.deepStrictEqual(
        records.map((record) => record.id),
        ["connectors_1"]
      )
    })
  )
})
