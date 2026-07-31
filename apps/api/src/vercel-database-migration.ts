const hostedVercelEnvironments = ["preview", "production"] as const

type HostedVercelEnvironment = (typeof hostedVercelEnvironments)[number]

export type VercelDatabaseMigrationEnvironment = {
  readonly DATABASE_URL?: string
  readonly VERCEL?: string
  readonly VERCEL_ENV?: string
}

export type VercelDatabaseMigrationDecision =
  | {
      readonly kind: "migrate"
      readonly environment: HostedVercelEnvironment
    }
  | {
      readonly kind: "skip"
    }

function isHostedVercelEnvironment(value: string | undefined): value is HostedVercelEnvironment {
  return hostedVercelEnvironments.some((environment) => environment === value)
}

export function resolveVercelDatabaseMigration(
  environment: VercelDatabaseMigrationEnvironment
): VercelDatabaseMigrationDecision {
  if (environment.VERCEL !== "1" || !isHostedVercelEnvironment(environment.VERCEL_ENV)) {
    return { kind: "skip" }
  }

  const databaseUrl = environment.DATABASE_URL?.trim()

  if (databaseUrl === undefined || databaseUrl.length === 0) {
    throw new Error(
      `Vercel ${environment.VERCEL_ENV} deployment requires DATABASE_URL before database migrations can run.`
    )
  }

  return {
    environment: environment.VERCEL_ENV,
    kind: "migrate",
  }
}
