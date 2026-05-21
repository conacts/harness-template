import { organizationDigestCronJob } from "@repo/cron"
import { Effect } from "effect"

import { runPromiseEffectOrThrow } from "../../effect.js"
import {
  CronWorkflowStartError,
  CronWorkflowStarterMissingError,
  type CronServiceError,
} from "./errors.js"
import type { CronJobResponse } from "./schemas.js"

export type OrganizationDigestWorkflowInput = {
  readonly requestedAt: string
  readonly trigger: "cron"
}

export type OrganizationDigestWorkflowRun = {
  readonly runId: string
}

export type OrganizationDigestWorkflowStarter = {
  readonly startOrganizationDigest: (
    input: OrganizationDigestWorkflowInput
  ) => Promise<OrganizationDigestWorkflowRun>
  readonly startOrganizationDigestEffect?: (
    input: OrganizationDigestWorkflowInput
  ) => Effect.Effect<OrganizationDigestWorkflowRun, unknown>
}

export type CronService = {
  readonly triggerOrganizationDigest: () => Promise<CronJobResponse>
  readonly triggerOrganizationDigestEffect: () => Effect.Effect<CronJobResponse, CronServiceError>
}

export type CreateCronServiceOptions = {
  readonly now?: () => Date
  readonly workflows?: OrganizationDigestWorkflowStarter
}

export function createCronService(options: CreateCronServiceOptions = {}): CronService {
  const now = options.now ?? (() => new Date())
  const triggerOrganizationDigestEffect = Effect.fn("api.cron.service.triggerOrganizationDigest")(
    function* () {
      if (!options.workflows) {
        return yield* Effect.fail(new CronWorkflowStarterMissingError())
      }

      const run = yield* startOrganizationDigestWorkflowEffect(options.workflows, {
        requestedAt: now().toISOString(),
        trigger: "cron",
      })

      const response: CronJobResponse = {
        job: organizationDigestCronJob.id,
        ok: true,
        status: "started",
        workflowRunId: run.runId,
      }

      return response
    }
  )

  return {
    triggerOrganizationDigest: () => runPromiseEffectOrThrow(triggerOrganizationDigestEffect()),
    triggerOrganizationDigestEffect,
  }
}

const startOrganizationDigestWorkflowEffect = Effect.fn(
  "api.cron.service.startOrganizationDigestWorkflow"
)(function* (workflows: OrganizationDigestWorkflowStarter, input: OrganizationDigestWorkflowInput) {
  if (workflows.startOrganizationDigestEffect) {
    return yield* workflows
      .startOrganizationDigestEffect(input)
      .pipe(Effect.mapError((cause) => new CronWorkflowStartError({ cause })))
  }

  return yield* Effect.tryPromise({
    try: () => workflows.startOrganizationDigest(input),
    catch: (cause) => new CronWorkflowStartError({ cause }),
  })
})
