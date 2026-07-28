export const cronPathPrefix = "/api/cron"

export const cronJobIds = {
  organizationDigest: "organization-digest",
} as const

export type CronJobId = string

export type CronRoutePath = `/${string}`

export type CronApiPath = string

export type CronSchedule = string

export const cronJobStatuses = ["disabled-example", "enabled-product"] as const

export type CronJobStatus = (typeof cronJobStatuses)[number]

export type CronJobDefinition = {
  readonly description: string
  readonly id: CronJobId
  readonly path: CronApiPath
  readonly routePath: CronRoutePath
  readonly schedule: CronSchedule
  readonly status: CronJobStatus
}

export type CronJobRegistry = Readonly<Record<string, CronJobDefinition>>

export type VercelCronDefinition = {
  readonly path: CronApiPath
  readonly schedule: CronSchedule
}

const cronJobIdPattern = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/

const cronFields = [
  { name: "minute", minimum: 0, maximum: 59 },
  { name: "hour", minimum: 0, maximum: 23 },
  { name: "day-of-month", minimum: 1, maximum: 31 },
  { name: "month", minimum: 1, maximum: 12 },
  { name: "day-of-week", minimum: 0, maximum: 6 },
] as const

export const organizationDigestCronJob = defineCronJob({
  description:
    "Example daily organization digest workflow; disabled until product behavior exists.",
  id: cronJobIds.organizationDigest,
  routePath: "/organization-digest",
  schedule: "0 8 * * *",
  status: "disabled-example",
})

export const cronJobDefinitions = defineCronJobs({
  organizationDigest: organizationDigestCronJob,
})

export const cronJobs = Object.values(cronJobDefinitions)

export function defineCronJob(options: {
  readonly description: string
  readonly id: CronJobId
  readonly routePath: CronRoutePath
  readonly schedule: CronSchedule
  readonly status: CronJobStatus
}): CronJobDefinition {
  assertCronJobId(options.id)
  assertRoutePath(options.routePath)
  assertCronSchedule(options.schedule)

  return {
    ...options,
    path: `${cronPathPrefix}${options.routePath}`,
  }
}

export function defineCronJobs<const Registry extends CronJobRegistry>(jobs: Registry): Registry {
  const definitions = Object.values(jobs)

  assertUniqueCronJobField(definitions, "id")
  assertUniqueCronJobField(definitions, "path")

  return jobs
}

export function createVercelCronDefinitions(
  jobs: CronJobRegistry | readonly CronJobDefinition[] = cronJobDefinitions
): VercelCronDefinition[] {
  return getCronJobList(jobs)
    .filter(isCronJobEnabled)
    .map((job) => ({
      path: job.path,
      schedule: job.schedule,
    }))
}

export function isCronJobEnabled(job: CronJobDefinition): boolean {
  return job.status === "enabled-product"
}

export function hasEnabledCronJobs(
  jobs: CronJobRegistry | readonly CronJobDefinition[] = cronJobDefinitions
): boolean {
  return getCronJobList(jobs).some(isCronJobEnabled)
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
  const fields = value.trim().split(/\s+/)

  if (fields.length !== cronFields.length) {
    throw new Error(`Invalid Vercel cron schedule "${value}". Use five-field cron syntax.`)
  }

  for (const [index, field] of fields.entries()) {
    const definition = cronFields[index]

    if (!definition || !field) {
      throw new Error(`Invalid Vercel cron schedule "${value}". Use five-field cron syntax.`)
    }

    assertCronField(value, field, definition)
  }

  if (fields[2] !== "*" && fields[4] !== "*") {
    throw new Error(
      `Invalid Vercel cron schedule "${value}". Day-of-month and day-of-week cannot both be constrained; set one field to "*".`
    )
  }
}

function assertCronField(
  schedule: string,
  field: string,
  definition: (typeof cronFields)[number]
): void {
  const segments = field.split(",")

  if (segments.some((segment) => segment.length === 0)) {
    throwInvalidCronField(schedule, definition)
  }

  for (const segment of segments) {
    const [base, step, extra] = segment.split("/")

    if (base === undefined || base.length === 0 || extra !== undefined) {
      throwInvalidCronField(schedule, definition)
    }

    if (step !== undefined) {
      assertCronNumber(schedule, step, 1, definition.maximum, definition)
    }

    if (base === "*") {
      continue
    }

    const range = /^(\d+)-(\d+)$/.exec(base)

    if (range) {
      const start = assertCronNumber(
        schedule,
        range[1] ?? "",
        definition.minimum,
        definition.maximum,
        definition
      )
      const end = assertCronNumber(
        schedule,
        range[2] ?? "",
        definition.minimum,
        definition.maximum,
        definition
      )

      if (start >= end) {
        throwInvalidCronField(schedule, definition)
      }

      continue
    }

    assertCronNumber(schedule, base, definition.minimum, definition.maximum, definition)
  }
}

function assertCronNumber(
  schedule: string,
  value: string,
  minimum: number,
  maximum: number,
  definition: (typeof cronFields)[number]
): number {
  if (!/^\d+$/.test(value)) {
    throwInvalidCronField(schedule, definition)
  }

  const parsed = Number(value)

  if (!Number.isSafeInteger(parsed) || parsed < minimum || parsed > maximum) {
    throwInvalidCronField(schedule, definition)
  }

  return parsed
}

function throwInvalidCronField(schedule: string, definition: (typeof cronFields)[number]): never {
  throw new Error(
    `Invalid Vercel cron schedule "${schedule}". The ${definition.name} field must use numeric values from ${definition.minimum} to ${definition.maximum}, with optional wildcards, lists, ranges, or steps.`
  )
}

function assertUniqueCronJobField(
  definitions: readonly CronJobDefinition[],
  field: keyof Pick<CronJobDefinition, "id" | "path">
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
  return isCronJobDefinitionArray(jobs) ? [...jobs] : Object.values(jobs)
}

function isCronJobDefinitionArray(
  jobs: CronJobRegistry | readonly CronJobDefinition[]
): jobs is readonly CronJobDefinition[] {
  return Array.isArray(jobs)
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
