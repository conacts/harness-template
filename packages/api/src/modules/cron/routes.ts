import { createRoute, OpenAPIHono } from "@hono/zod-openapi"
import { organizationDigestCronJob, workspaceOutboxDrainCronJob } from "@repo/cron"
import type { WorkspaceOutboxRepository, WorkspaceQueuePublisher } from "@repo/workspaces"
import { Effect } from "effect"

import { jsonResponse } from "../../openapi.js"
import { errorResponseSchema } from "../../schemas.js"

import { CronSecretMissingError, CronUnauthorizedError } from "./errors.js"
import { runCronRouteEffect } from "./route-errors.js"
import { cronJobResponseSchema, workspaceOutboxDrainCronJobResponseSchema } from "./schemas.js"
import {
  createCronService,
  type CronService,
  type OrganizationDigestWorkflowStarter,
} from "./service.js"

export type CreateCronRoutesOptions = {
  readonly cronSecret?: string
  readonly service?: CronService
  readonly workspaceOutboxRepository?: WorkspaceOutboxRepository
  readonly workspaceQueuePublisher?: WorkspaceQueuePublisher
  readonly workflows?: OrganizationDigestWorkflowStarter
}

const organizationDigestRoute = createRoute({
  method: "get",
  operationId: "triggerOrganizationDigestCron",
  path: organizationDigestCronJob.routePath,
  responses: {
    202: jsonResponse("The organization digest cron trigger was accepted.", cronJobResponseSchema),
    401: jsonResponse("The request is not an authorized cron invocation.", errorResponseSchema),
    500: jsonResponse("Cron authentication is not configured.", errorResponseSchema),
  },
  summary: "Trigger the scheduled organization digest workflow.",
  tags: ["Cron"],
})

const workspaceOutboxDrainRoute = createRoute({
  method: "get",
  operationId: "triggerWorkspaceOutboxDrainCron",
  path: workspaceOutboxDrainCronJob.routePath,
  responses: {
    202: jsonResponse(
      "The workspace outbox drain cron trigger was accepted.",
      workspaceOutboxDrainCronJobResponseSchema
    ),
    401: jsonResponse("The request is not an authorized cron invocation.", errorResponseSchema),
    500: jsonResponse("Cron workspace outbox drain is not configured.", errorResponseSchema),
  },
  summary: "Drain retryable workspace outbox events.",
  tags: ["Cron"],
})

export function createCronRoutes(options: CreateCronRoutesOptions = {}) {
  const app = new OpenAPIHono()
  const service =
    options.service ??
    createCronService({
      workspaceOutboxRepository: options.workspaceOutboxRepository,
      workspaceQueuePublisher: options.workspaceQueuePublisher,
      workflows: options.workflows,
    })

  app.openapi(organizationDigestRoute, async (c) => {
    return c.json(
      await runCronRouteEffect(
        Effect.gen(function* () {
          yield* assertCronAuthorizedEffect({
            authorization: c.req.header("authorization"),
            cronSecret: options.cronSecret,
          })

          return yield* service.triggerOrganizationDigestEffect()
        })
      ),
      202
    )
  })

  app.openapi(workspaceOutboxDrainRoute, async (c) => {
    return c.json(
      await runCronRouteEffect(
        Effect.gen(function* () {
          yield* assertCronAuthorizedEffect({
            authorization: c.req.header("authorization"),
            cronSecret: options.cronSecret,
          })

          return yield* service.triggerWorkspaceOutboxDrainEffect()
        })
      ),
      202
    )
  })

  return app
}

function assertCronAuthorizedEffect(options: {
  readonly authorization: string | undefined
  readonly cronSecret?: string
}) {
  if (!options.cronSecret) {
    return Effect.fail(new CronSecretMissingError())
  }

  if (options.authorization !== `Bearer ${options.cronSecret}`) {
    return Effect.fail(new CronUnauthorizedError())
  }

  return Effect.void
}
