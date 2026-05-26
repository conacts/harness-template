import { Effect } from "effect"

import { ConnectorsInputError, ConnectorsRepositoryError } from "../errors.js"
import { createMemoryConnectorsRepository } from "../repository/index.js"
import type {
  CreateConnectorsRecordServiceInput,
  CreateConnectorsServiceOptions,
  ConnectorsHealth,
  ConnectorsService,
} from "./types.js"

const defaultListLimit = 100

export function createConnectorsService(
  options: CreateConnectorsServiceOptions = {}
): ConnectorsService {
  const createId = options.createId ?? (() => "connectors_" + crypto.randomUUID())
  const now = options.now ?? (() => new Date())
  const packageName = options.packageName ?? "@repo/connectors"
  const getRepository = options.getRepository
  const memoryRepository = createMemoryConnectorsRepository()
  const resolveRepositoryEffect = Effect.fn("connectors.service.resolveRepository")(function* () {
    if (!getRepository) {
      return memoryRepository
    }

    return yield* Effect.tryPromise({
      try: () => Promise.resolve(getRepository()),
      catch: (cause) =>
        new ConnectorsRepositoryError({
          cause,
          operation: "resolveConnectorsRepository",
        }),
    })
  })
  const checkHealthEffect = Effect.fn("connectors.service.checkHealth")(() =>
    Effect.succeed({
      ok: true,
      packageName,
    } satisfies ConnectorsHealth)
  )
  const createConnectorsRecordEffect = Effect.fn("connectors.service.createRecord")(function* (
    input: CreateConnectorsRecordServiceInput
  ) {
    const repository = yield* resolveRepositoryEffect()
    const name = yield* normalizeRequiredTextEffect("name", input.name)
    const createdAt = now()

    return yield* repository.createConnectorsRecordEffect({
      createdAt,
      id: yield* normalizeRequiredTextEffect("id", createId()),
      name,
      updatedAt: createdAt,
    })
  })
  const listConnectorsRecordsEffect = Effect.fn("connectors.service.listRecords")(function* () {
    const repository = yield* resolveRepositoryEffect()

    return yield* repository.listConnectorsRecordsEffect({
      limit: defaultListLimit,
    })
  })

  return {
    checkHealthEffect,
    createConnectorsRecordEffect,
    listConnectorsRecordsEffect,
  }
}

const normalizeRequiredTextEffect = Effect.fn("connectors.service.normalizeRequiredText")(
  function* (field: string, value: string) {
    const normalized = value.trim()

    if (!normalized) {
      return yield* Effect.fail(
        new ConnectorsInputError({
          field,
          message: `Connectors ${field} must be a non-empty string.`,
        })
      )
    }

    return normalized
  }
)
