import { organizationDigestCronJob, workspaceOutboxDrainCronJob } from "@repo/cron"
import {
  createDefaultWorkspaceOutboxRepositoryEffect,
  dispatchReadyWorkspaceOutboxEventsEffect,
  type WorkspaceOutboxDispatchResult,
  type WorkspaceOutboxRepository,
  type WorkspaceQueuePublisher,
} from "@repo/workspaces"
import { Effect } from "effect"

import { runPromiseEffectOrThrow } from "../../effect.js"
import {
  CronWorkflowStartError,
  CronWorkflowStarterMissingError,
  CronWorkspaceOutboxDrainError,
  CronWorkspaceOutboxPublisherMissingError,
  type CronServiceError,
} from "./errors.js"
import type { CronJobResponse, WorkspaceOutboxDrainCronJobResponse } from "./schemas.js"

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
  readonly triggerWorkspaceOutboxDrain: () => Promise<WorkspaceOutboxDrainCronJobResponse>
  readonly triggerWorkspaceOutboxDrainEffect: () => Effect.Effect<
    WorkspaceOutboxDrainCronJobResponse,
    CronServiceError
  >
}

export type CreateCronServiceOptions = {
  readonly now?: () => Date
  readonly workspaceOutboxRepository?: WorkspaceOutboxRepository
  readonly workspaceQueuePublisher?: WorkspaceQueuePublisher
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
  const resolveWorkspaceOutboxRepositoryEffect = Effect.fn(
    "api.cron.service.resolveWorkspaceOutboxRepository"
  )(function* () {
    if (options.workspaceOutboxRepository) {
      return options.workspaceOutboxRepository
    }

    return yield* createDefaultWorkspaceOutboxRepositoryEffect().pipe(
      Effect.mapError((cause) => new CronWorkspaceOutboxDrainError({ cause }))
    )
  })
  const triggerWorkspaceOutboxDrainEffect = Effect.fn(
    "api.cron.service.triggerWorkspaceOutboxDrain"
  )(function* () {
    if (!options.workspaceQueuePublisher) {
      return yield* Effect.fail(new CronWorkspaceOutboxPublisherMissingError())
    }

    const repository = yield* resolveWorkspaceOutboxRepositoryEffect()
    const results = yield* dispatchReadyWorkspaceOutboxEventsEffect({
      now,
      queuePublisher: options.workspaceQueuePublisher,
      repository,
    }).pipe(Effect.mapError((cause) => new CronWorkspaceOutboxDrainError({ cause })))

    return buildWorkspaceOutboxDrainResponse(results)
  })

  return {
    triggerOrganizationDigest: () => runPromiseEffectOrThrow(triggerOrganizationDigestEffect()),
    triggerOrganizationDigestEffect,
    triggerWorkspaceOutboxDrain: () => runPromiseEffectOrThrow(triggerWorkspaceOutboxDrainEffect()),
    triggerWorkspaceOutboxDrainEffect,
  }
}

function buildWorkspaceOutboxDrainResponse(
  results: readonly WorkspaceOutboxDispatchResult[]
): WorkspaceOutboxDrainCronJobResponse {
  const delivered = results.filter((result) => result.status === "delivered").length
  const retryable = results.filter((result) => result.status === "retryable").length
  const alreadyDelivered = results.filter((result) => result.status === "already_delivered").length

  return {
    alreadyDelivered,
    delivered,
    job: workspaceOutboxDrainCronJob.id,
    ok: true,
    retryable,
    status: "drained",
    total: results.length,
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
