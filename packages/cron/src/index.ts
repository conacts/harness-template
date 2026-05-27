export const cronPathPrefix = "/api/cron"

export const cronJobIds = {
  organizationDigest: "organization-digest",
  workspaceOutboxDrain: "workspace-outbox-drain",
} as const

export type CronJobId = (typeof cronJobIds)[keyof typeof cronJobIds]

export type CronRoutePath = `/${string}`

export type CronApiPath = `${typeof cronPathPrefix}${CronRoutePath}`

export type CronSchedule = `${string} ${string} ${string} ${string} ${string}`

export type CronJobDefinition = {
  readonly description: string
  readonly id: CronJobId
  readonly path: CronApiPath
  readonly routePath: CronRoutePath
  readonly schedule: CronSchedule
  readonly vercelCron: boolean
}

export type CronJobRegistry = Readonly<Record<string, CronJobDefinition>>

export type VercelCronDefinition = {
  readonly path: CronApiPath
  readonly schedule: CronSchedule
}

const cronJobIdPattern = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/

export const organizationDigestCronJob = defineCronJob({
  description: "Start the daily organization digest workflow.",
  id: cronJobIds.organizationDigest,
  routePath: "/organization-digest",
  schedule: "0 8 * * *",
})

export const workspaceOutboxDrainCronJob = defineCronJob({
  description: "Drain retryable workspace outbox events.",
  id: cronJobIds.workspaceOutboxDrain,
  routePath: "/workspace-outbox-drain",
  schedule: "10 8 * * *",
  vercelCron: false,
})

export const cronJobDefinitions = defineCronJobs({
  organizationDigest: organizationDigestCronJob,
  workspaceOutboxDrain: workspaceOutboxDrainCronJob,
})

export const cronJobs = Object.values(cronJobDefinitions)

export function defineCronJob(options: {
  readonly description: string
  readonly id: CronJobId
  readonly routePath: CronRoutePath
  readonly schedule: CronSchedule
  readonly vercelCron?: boolean
}): CronJobDefinition {
  assertCronJobId(options.id)
  assertRoutePath(options.routePath)
  assertCronSchedule(options.schedule)

  return {
    ...options,
    path: `${cronPathPrefix}${options.routePath}`,
    vercelCron: options.vercelCron ?? true,
  }
}

export function defineCronJobs<const Registry extends CronJobRegistry>(jobs: Registry): Registry {
  const definitions = Object.values(jobs)

  assertUniqueCronJobField(definitions, "id")
  assertUniqueCronJobField(definitions, "path")
  assertUniqueCronJobField(definitions, "schedule")

  return jobs
}

export function createVercelCronDefinitions(
  jobs: CronJobRegistry | readonly CronJobDefinition[] = cronJobDefinitions
): VercelCronDefinition[] {
  return getCronJobList(jobs)
    .filter((job) => job.vercelCron)
    .map((job) => ({
      path: job.path,
      schedule: job.schedule,
    }))
}

export function assertVercelCronDefinitions(
  actual: readonly VercelCronDefinition[] | undefined,
  expected: readonly VercelCronDefinition[] = createVercelCronDefinitions()
): void {
  const normalizedActual = normalizeVercelCronDefinitions(actual ?? [])
  const normalizedExpected = normalizeVercelCronDefinitions(expected)

  if (JSON.stringify(normalizedActual) !== JSON.stringify(normalizedExpected)) {
    throw new Error(
      [
        "Vercel cron configuration does not match @repo/cron definitions.",
        `Expected: ${JSON.stringify(normalizedExpected)}`,
        `Received: ${JSON.stringify(normalizedActual)}`,
      ].join("\n")
    )
  }
}

function assertCronJobId(value: string): void {
  if (!cronJobIdPattern.test(value)) {
    throw new Error(`Invalid cron job id "${value}". Use lowercase kebab-case.`)
  }
}

function assertRoutePath(value: string): void {
  if (value === "/" || !value.startsWith("/") || value.startsWith(`${cronPathPrefix}/`)) {
    throw new Error(`Invalid cron route path "${value}". Use a module-local path like "/daily".`)
  }
}

function assertCronSchedule(value: string): void {
  if (value.trim().split(/\s+/).length !== 5) {
    throw new Error(`Invalid Vercel cron schedule "${value}". Use five-field cron syntax.`)
  }
}

function assertUniqueCronJobField(
  definitions: readonly CronJobDefinition[],
  field: keyof Pick<CronJobDefinition, "id" | "path" | "schedule">
): void {
  const seen = new Set<string>()

  for (const definition of definitions) {
    const value = definition[field]

    if (seen.has(value)) {
      throw new Error(`Duplicate cron job ${field} "${value}".`)
    }

    seen.add(value)
  }
}

function getCronJobList(jobs: CronJobRegistry | readonly CronJobDefinition[]): CronJobDefinition[] {
  return Array.isArray(jobs) ? [...jobs] : Object.values(jobs)
}

function normalizeVercelCronDefinitions(
  definitions: readonly VercelCronDefinition[]
): VercelCronDefinition[] {
  return [...definitions]
    .map((definition) => ({
      path: definition.path,
      schedule: definition.schedule,
    }))
    .sort((left, right) => left.path.localeCompare(right.path))
}
