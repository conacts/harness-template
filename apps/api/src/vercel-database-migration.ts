const hostedVercelEnvironments = ["preview", "production"] as const

type HostedVercelEnvironment = (typeof hostedVercelEnvironments)[number]

export type VercelDatabaseMigrationEnvironment = {
  readonly DATABASE_URL?: string
  readonly PREVIEW_DATABASE_REVISION_SHA?: string
  readonly VERCEL?: string
  readonly VERCEL_ENV?: string
  readonly VERCEL_GIT_COMMIT_SHA?: string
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

  const expectedRevision = environment.PREVIEW_DATABASE_REVISION_SHA?.trim()
  const deploymentRevision = environment.VERCEL_GIT_COMMIT_SHA?.trim()

  if (environment.VERCEL_ENV === "preview") {
    if (expectedRevision === undefined || !/^[a-f\d]{40}$/iu.test(expectedRevision)) {
      throw new Error(
        "Vercel preview deployment requires PREVIEW_DATABASE_REVISION_SHA before database migrations can run."
      )
    }

    if (deploymentRevision === undefined || expectedRevision !== deploymentRevision) {
      throw new Error(
        "Vercel preview database revision does not match VERCEL_GIT_COMMIT_SHA; refusing to migrate."
      )
    }
  } else if (expectedRevision !== undefined) {
    throw new Error("Vercel production deployment must not receive PREVIEW_DATABASE_REVISION_SHA.")
  }

  return {
    environment: environment.VERCEL_ENV,
    kind: "migrate",
  }
}
