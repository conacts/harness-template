import { Effect } from "effect"

import {
  type AgentApprovalRequestStatus,
  agentRunResourceType,
  type AgentOrganizationContext,
  type AgentToolInvocationStatus,
} from "../agents.js"
import { AgentsInputError, AgentsNotFoundError } from "../errors.js"
import type {
  AgentRunRecord,
  AgentsRepository,
  UpdateAgentToolInvocationStatusRecordInput,
} from "../repository/index.js"
import type { RecordAgentStepInput } from "./types.js"

type AgentsRunStatusRepository = Pick<AgentsRepository, "updateAgentRunStatusEffect">

export const normalizeStepTimestampsEffect = Effect.fn("agents.service.normalizeStepTimestamps")(
  function* (
    input: Pick<
      RecordAgentStepInput,
      "completedAt" | "errorMessage" | "failedAt" | "startedAt" | "status"
    >,
    now: () => Date
  ) {
    if (
      input.status === "failed" &&
      (input.errorMessage === null ||
        input.errorMessage === undefined ||
        input.errorMessage.length === 0)
    ) {
      return yield* Effect.fail(
        new AgentsInputError({
          field: "errorMessage",
          message: "Failed agent run steps require an errorMessage.",
        })
      )
    }

    if (input.status === "pending" || input.status === "skipped") {
      return emptyStatusTimestamps()
    }

    const timestamp = now()

    if (input.status === "running") {
      return {
        completedAt: null,
        failedAt: null,
        startedAt: input.startedAt ?? timestamp,
      }
    }

    if (input.status === "completed") {
      return {
        completedAt: input.completedAt ?? timestamp,
        failedAt: null,
        startedAt: input.startedAt ?? timestamp,
      }
    }

    return {
      completedAt: null,
      failedAt: input.failedAt ?? timestamp,
      startedAt: input.startedAt ?? timestamp,
    }
  }
)

export const normalizeToolInvocationTimestampsEffect = Effect.fn(
  "agents.service.normalizeToolInvocationTimestamps"
)(function* (
  input: {
    readonly canceledAt: Date | null
    readonly completedAt: Date | null
    readonly deniedAt: Date | null
    readonly errorMessage: string | null
    readonly failedAt: Date | null
    readonly startedAt: Date | null
    readonly status: AgentToolInvocationStatus
  },
  now: () => Date
) {
  if (
    input.status === "failed" &&
    (input.errorMessage === null || input.errorMessage.length === 0)
  ) {
    return yield* Effect.fail(
      new AgentsInputError({
        field: "errorMessage",
        message: "Failed agent tool invocations require an errorMessage.",
      })
    )
  }

  if (input.status === "pending" || input.status === "waiting_for_approval") {
    return {
      canceledAt: null,
      completedAt: null,
      deniedAt: null,
      failedAt: null,
      startedAt: null,
    }
  }

  const timestamp = now()

  if (input.status === "running") {
    return {
      canceledAt: null,
      completedAt: null,
      deniedAt: null,
      failedAt: null,
      startedAt: input.startedAt ?? timestamp,
    }
  }

  if (input.status === "completed") {
    return {
      canceledAt: null,
      completedAt: input.completedAt ?? timestamp,
      deniedAt: null,
      failedAt: null,
      startedAt: input.startedAt ?? timestamp,
    }
  }

  if (input.status === "failed") {
    return {
      canceledAt: null,
      completedAt: null,
      deniedAt: null,
      failedAt: input.failedAt ?? timestamp,
      startedAt: input.startedAt ?? timestamp,
    }
  }

  if (input.status === "denied") {
    return {
      canceledAt: null,
      completedAt: null,
      deniedAt: input.deniedAt ?? timestamp,
      failedAt: null,
      startedAt: null,
    }
  }

  return {
    canceledAt: input.canceledAt ?? timestamp,
    completedAt: null,
    deniedAt: null,
    failedAt: null,
    startedAt: null,
  }
})

export function approvalResolutionToolStatusValues(
  status: Exclude<AgentApprovalRequestStatus, "pending">,
  resolvedAt: Date
): UpdateAgentToolInvocationStatusRecordInput["values"] {
  if (status === "approved") {
    return {
      startedAt: resolvedAt,
      status: "running",
    }
  }

  if (status === "denied") {
    return {
      deniedAt: resolvedAt,
      status: "denied",
    }
  }

  return {
    canceledAt: resolvedAt,
    status: "canceled",
  }
}

export const updateRunStatusOrNotFoundEffect = Effect.fn("agents.service.updateRunStatus")(
  function* (
    repository: AgentsRunStatusRepository,
    context: AgentOrganizationContext,
    input: {
      readonly agentRunId: string
      readonly values: {
        readonly canceledAt?: Date | null
        readonly completedAt?: Date | null
        readonly errorCode?: string | null
        readonly errorMessage?: string | null
        readonly failedAt?: Date | null
        readonly startedAt?: Date | null
        readonly status: AgentRunRecord["status"]
      }
    }
  ) {
    const updated = yield* repository.updateAgentRunStatusEffect({
      agentRunId: input.agentRunId,
      organizationId: context.organizationId,
      values: input.values,
    })

    if (!updated) {
      return yield* Effect.fail(
        new AgentsNotFoundError({
          resourceId: input.agentRunId,
          resourceType: agentRunResourceType,
        })
      )
    }

    return updated
  }
)

export function isTerminalRunStatus(status: AgentRunRecord["status"]): boolean {
  return status === "completed" || status === "failed" || status === "canceled"
}

export function isTerminalToolInvocationStatus(status: AgentToolInvocationStatus): boolean {
  return (
    status === "completed" || status === "failed" || status === "denied" || status === "canceled"
  )
}

export function normalizeLimit(
  value: number | undefined,
  defaultLimit: number,
  maxLimit: number
): number {
  if (value === undefined || value === 0) {
    return defaultLimit
  }

  if (value < 1) {
    return defaultLimit
  }

  return Math.min(value, maxLimit)
}

function emptyStatusTimestamps() {
  return {
    completedAt: null,
    failedAt: null,
    startedAt: null,
  }
}
