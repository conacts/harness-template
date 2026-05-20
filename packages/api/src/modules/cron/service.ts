import { organizationDigestCronJob } from "@repo/cron"

import { ApiError } from "../../errors.js"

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
}

export type CronService = {
  triggerOrganizationDigest: () => Promise<CronJobResponse>
}

export type CreateCronServiceOptions = {
  readonly now?: () => Date
  readonly workflows?: OrganizationDigestWorkflowStarter
}

export function createCronService(options: CreateCronServiceOptions = {}): CronService {
  const now = options.now ?? (() => new Date())

  return {
    async triggerOrganizationDigest() {
      if (!options.workflows) {
        throw new ApiError(
          500,
          "CRON_WORKFLOW_STARTER_MISSING",
          "Cron workflow starter is not configured."
        )
      }

      const run = await options.workflows.startOrganizationDigest({
        requestedAt: now().toISOString(),
        trigger: "cron",
      })

      return {
        job: organizationDigestCronJob.id,
        ok: true,
        status: "started",
        workflowRunId: run.runId,
      }
    },
  }
}
