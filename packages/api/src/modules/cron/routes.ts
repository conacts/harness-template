import { createRoute, OpenAPIHono } from "@hono/zod-openapi"
import { organizationDigestCronJob } from "@repo/cron"

import { ApiError } from "../../errors.js"
import { jsonResponse } from "../../openapi.js"
import { errorResponseSchema } from "../../schemas.js"

import { cronJobResponseSchema } from "./schemas.js"
import {
  createCronService,
  type CronService,
  type OrganizationDigestWorkflowStarter,
} from "./service.js"

export type CreateCronRoutesOptions = {
  readonly cronSecret?: string
  readonly service?: CronService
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

export function createCronRoutes(options: CreateCronRoutesOptions = {}) {
  const app = new OpenAPIHono()
  const service =
    options.service ??
    createCronService({
      workflows: options.workflows,
    })

  app.openapi(organizationDigestRoute, async (c) => {
    assertCronAuthorized({
      authorization: c.req.header("authorization"),
      cronSecret: options.cronSecret,
    })

    return c.json(await service.triggerOrganizationDigest(), 202)
  })

  return app
}

function assertCronAuthorized(options: {
  readonly authorization: string | undefined
  readonly cronSecret?: string
}) {
  if (!options.cronSecret) {
    throw new ApiError(500, "CRON_SECRET_MISSING", "Cron secret is not configured.")
  }

  if (options.authorization !== `Bearer ${options.cronSecret}`) {
    throw new ApiError(401, "CRON_UNAUTHORIZED", "Unauthorized cron request.")
  }
}
