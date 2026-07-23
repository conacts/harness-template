import { createAuditService, type AuditContext, type AuditService } from "@repo/audit"
import { createToolsService, type ToolsService } from "@repo/tools"
import { Effect } from "effect"

import {
  createAgentApprovalRequestId,
  createAgentArtifactId,
  createAgentPermissionSnapshotId,
  createAgentProfileId,
  createAgentRunId,
  createAgentRunStepId,
  createAgentToolInvocationId,
  type AgentOrganizationContext,
} from "../agents.js"
import { AgentsRepositoryError } from "../errors.js"
import { createDefaultAgentsRepositoryEffect, type AgentsRepository } from "../repository/index.js"
import {
  createAgentsLifecycleTransactionRunner,
  type RunAgentsLifecycleTransactionEffect,
} from "./transactions/index.js"
import {
  createAgentArtifactLinkValidator,
  type AgentArtifactLinkValidator,
} from "./artifact-links.js"
import {
  createAgentExecutionLinkValidator,
  type AgentExecutionLinkValidator,
} from "./execution-links.js"
import type { AgentsHealth, AgentsService, CreateAgentsServiceOptions } from "./types.js"

export type AgentsServiceDependencies = {
  readonly artifactLinks: AgentArtifactLinkValidator
  readonly auditService: AuditService
  readonly createApprovalRequestId: () => string
  readonly createArtifactId: () => string
  readonly createPermissionSnapshotId: () => string
  readonly createProfileId: () => string
  readonly createRunId: () => string
  readonly createStepId: () => string
  readonly createToolInvocationId: () => string
  readonly executionLinks: AgentExecutionLinkValidator
  readonly now: () => Date
  readonly packageName: string
  readonly resolveRepositoryEffect: () => Effect.Effect<AgentsRepository, AgentsRepositoryError>
  readonly runLifecycleTransactionEffect: RunAgentsLifecycleTransactionEffect
  readonly toolsService: ToolsService
}

export function createAgentsServiceDependencies(
  options: CreateAgentsServiceOptions = {}
): AgentsServiceDependencies {
  const getRepository = options.getRepository
  const auditService = options.audit ?? createAuditService()
  const resolveRepositoryEffect = Effect.fn("agents.service.resolveRepository")(function* () {
    if (!getRepository) {
      return yield* createDefaultAgentsRepositoryEffect()
    }

    return yield* Effect.tryPromise({
      try: () => Promise.resolve(getRepository()),
      catch: (cause) =>
        new AgentsRepositoryError({
          cause,
          operation: "resolveAgentsRepository",
        }),
    })
  })

  return {
    artifactLinks: options.artifactLinks ?? createAgentArtifactLinkValidator(),
    auditService,
    createApprovalRequestId: options.createApprovalRequestId ?? createAgentApprovalRequestId,
    createArtifactId: options.createArtifactId ?? createAgentArtifactId,
    createPermissionSnapshotId:
      options.createPermissionSnapshotId ?? createAgentPermissionSnapshotId,
    createProfileId: options.createProfileId ?? createAgentProfileId,
    createRunId: options.createRunId ?? createAgentRunId,
    createStepId: options.createStepId ?? createAgentRunStepId,
    createToolInvocationId: options.createToolInvocationId ?? createAgentToolInvocationId,
    executionLinks: options.executionLinks ?? createAgentExecutionLinkValidator(),
    now: options.now ?? (() => new Date()),
    packageName: options.packageName ?? "@repo/agents",
    resolveRepositoryEffect,
    runLifecycleTransactionEffect: createAgentsLifecycleTransactionRunner({
      auditService,
      resolveRepositoryEffect,
      useDefaultTransaction: !getRepository && !options.audit,
    }),
    toolsService: options.tools ?? createToolsService(),
  }
}

export function createCheckHealthEffect(
  dependencies: AgentsServiceDependencies
): AgentsService["checkHealthEffect"] {
  return Effect.fn("agents.service.checkHealth")(() =>
    Effect.succeed({
      ok: true,
      packageName: dependencies.packageName,
    } satisfies AgentsHealth)
  )
}

export function createContextAuditContext(context: AgentOrganizationContext): AuditContext {
  return {
    correlationId: context.correlationId,
    requestId: context.requestId,
  }
}
