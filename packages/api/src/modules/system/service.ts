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
  const getHealthEffect = Effect.fn("api.system.service.health")(() =>
    Effect.succeed({
      ok: true,
      service: "api",
    } satisfies HealthResponse)
  )
  const getReadinessEffect = Effect.fn("api.system.service.readiness")(function* () {
    const database = yield* Effect.tryPromise({
      try: () => checkDatabase(),
      catch: () => undefined,
    }).pipe(
      Effect.map(toPublicDatabaseReadinessCheck),
      Effect.catch(() => Effect.succeed(createDatabaseUnavailableReadinessCheck()))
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

function toPublicDatabaseReadinessCheck(check: ReadinessCheck): ReadinessCheck {
  if (check.ok) {
    return {
      ok: true,
    }
  }

  return createDatabaseUnavailableReadinessCheck()
}

function createDatabaseUnavailableReadinessCheck(): ReadinessCheck {
  return {
    error: "Database dependency is unavailable.",
    ok: false,
  }
}
