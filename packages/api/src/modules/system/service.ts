import { Effect } from "effect"

import type { HealthResponse, ReadinessCheck, ReadinessResponse } from "./schemas.js"

export type SystemService = {
  readonly getHealth: () => HealthResponse
  readonly getHealthEffect: () => Effect.Effect<HealthResponse>
  readonly getReadiness: () => Promise<ReadinessResponse>
  readonly getReadinessEffect: () => Effect.Effect<ReadinessResponse>
}

export type CreateSystemServiceOptions = {
  readonly checkDatabase?: () => Promise<ReadinessCheck>
}

export function createSystemService(options: CreateSystemServiceOptions = {}): SystemService {
  const checkDatabase = options.checkDatabase ?? defaultCheckDatabase
  const getHealthEffect = Effect.fn("api.system.service.health")(function* () {
    const health: HealthResponse = {
      ok: true,
      service: "api",
    }

    return health
  })
  const getReadinessEffect = Effect.fn("api.system.service.readiness")(function* () {
    const database = yield* Effect.tryPromise({
      try: () => checkDatabase(),
      catch: (cause) => getErrorMessage(cause),
    }).pipe(
      Effect.catch((message: string) =>
        Effect.succeed({
          error: message,
          ok: false,
        } satisfies ReadinessCheck)
      )
    )

    return {
      database,
      ok: database.ok,
    }
  })

  return {
    getHealth: () => Effect.runSync(getHealthEffect()),
    getHealthEffect,
    getReadiness: () => Effect.runPromise(getReadinessEffect()),
    getReadinessEffect,
  }
}

async function defaultCheckDatabase(): Promise<ReadinessCheck> {
  const { pool } = await import("@repo/db/client")

  await pool.query("select 1")

  return { ok: true }
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message
  }

  return "Unknown readiness error."
}
