import { Effect } from "effect"

import { type HarnessContext } from "./context.js"
import {
  type HarnessDatabaseSetupError,
  HarnessPostgresRemoteSetupUrlError,
  HarnessPostgresSetupUrlInvalidError,
} from "./errors.js"
import { runPromiseEffectOrThrow } from "./internal/effect-runtime.js"
import { HarnessPostgres, provideHarnessPlatform } from "./platform.js"

const LOCAL_POSTGRES_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "host.docker.internal"])

export type HarnessDatabaseSetupResult = {
  created: boolean
  databaseName: string
  databaseUrl: string
}

export type HarnessDatabaseSetupEffect = Effect.Effect<
  HarnessDatabaseSetupResult,
  HarnessDatabaseSetupError,
  HarnessPostgres
>

type DatabaseExistsRow = {
  exists: boolean
}

export function setupHarnessDatabase(context: HarnessContext): Promise<HarnessDatabaseSetupResult> {
  return runPromiseEffectOrThrow(provideHarnessPlatform(setupHarnessDatabaseEffect(context)))
}

export const setupHarnessDatabaseEffect = Effect.fn("harness.database.setup")(function* (
  context: HarnessContext
) {
  yield* assertLocalPostgresUrlEffect(context.postgres.baseDatabaseUrl)
  yield* assertLocalPostgresUrlEffect(context.resources.databaseUrl)

  const postgres = yield* HarnessPostgres
  const rows = yield* postgres.query<DatabaseExistsRow>({
    databaseUrl: context.postgres.baseDatabaseUrl,
    query: "select exists(select 1 from pg_database where datname = $1) as exists",
    values: [context.resources.databaseName],
  })
  const exists = rows[0]?.exists === true

  if (!exists) {
    yield* postgres.query({
      databaseUrl: context.postgres.baseDatabaseUrl,
      query: `create database ${quotePostgresIdentifier(context.resources.databaseName)}`,
    })
  }

  return {
    created: !exists,
    databaseName: context.resources.databaseName,
    databaseUrl: context.resources.databaseUrl,
  }
})

function assertLocalPostgresUrlEffect(
  databaseUrl: string
): Effect.Effect<void, HarnessPostgresRemoteSetupUrlError | HarnessPostgresSetupUrlInvalidError> {
  return Effect.gen(function* () {
    const url = yield* parsePostgresSetupUrlEffect(databaseUrl)

    if (!LOCAL_POSTGRES_HOSTS.has(url.hostname)) {
      return yield* Effect.fail(new HarnessPostgresRemoteSetupUrlError({ host: url.hostname }))
    }
  })
}

function parsePostgresSetupUrlEffect(
  databaseUrl: string
): Effect.Effect<URL, HarnessPostgresSetupUrlInvalidError> {
  return Effect.try({
    try: () => {
      const url = new URL(databaseUrl)

      if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") {
        throw new Error("Expected postgres:// or postgresql://.")
      }

      return url
    },
    catch: (cause) => new HarnessPostgresSetupUrlInvalidError({ cause, databaseUrl }),
  })
}

function quotePostgresIdentifier(identifier: string): string {
  return `"${identifier.replaceAll('"', '""')}"`
}
