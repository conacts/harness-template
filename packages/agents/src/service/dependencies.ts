import { randomBytes } from "node:crypto"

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
import { AgentsConfigurationError, AgentsRepositoryError } from "../errors.js"
import { createDefaultAgentsRepositoryEffect, type AgentsRepository } from "../repository/index.js"
import {
  createAgentsLifecycleTransactionRunner,
  type RunAgentsLifecycleTransactionEffect,
} from "./transactions/index.js"
import type { AgentsLifecycleRepository } from "./transactions/types.js"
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
  readonly resolveCursorSigningKeyEffect: () => Effect.Effect<string, AgentsConfigurationError>
  readonly resolveRepositoryEffect: () => Effect.Effect<AgentsRepository, AgentsRepositoryError>
  readonly runLifecycleTransactionEffect: RunAgentsServiceLifecycleTransactionEffect
  readonly toolsService: ToolsService
}

type AgentApprovalRequestIdentity = {
  readonly createdAt: Date
  readonly id: string
}

type AgentsServiceLifecycleResources = {
  readonly auditService: AuditService
  readonly createApprovalRequestIdentity: () => AgentApprovalRequestIdentity
  readonly createToolInvocationId: () => string
  readonly repository: AgentsLifecycleRepository
}

type RunAgentsServiceLifecycleTransactionEffect = <A, E>(
  run: (resources: AgentsServiceLifecycleResources) => Effect.Effect<A, E>
) => Effect.Effect<A, E | AgentsRepositoryError>

export function createAgentsServiceDependencies(
  options: CreateAgentsServiceOptions = {}
): AgentsServiceDependencies {
  validateAgentsPersistenceOptions(options)

  const cursorSigningKey = resolveCursorSigningKey(options.cursorSigningKey)
  const persistenceMode = options.persistenceMode ?? "database"
  const getRepository = persistenceMode === "database" ? undefined : options.getRepository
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
  const createApprovalRequestId = options.createApprovalRequestId ?? createAgentApprovalRequestId
  const createToolInvocationId = options.createToolInvocationId ?? createAgentToolInvocationId
  const resolveCursorSigningKeyEffect = Effect.fn("agents.service.resolveCursorSigningKey")(() =>
    Effect.succeed(cursorSigningKey)
  )
  const now = options.now ?? (() => new Date())
  const persistenceLifecycleTransactionEffect: RunAgentsLifecycleTransactionEffect = (() => {
    switch (options.persistenceMode) {
      case undefined:
      case "database":
        return createAgentsLifecycleTransactionRunner({
          mode: "database",
        })
      case "direct":
        return createAgentsLifecycleTransactionRunner({
          auditService: options.audit ?? createAuditService(),
          mode: "direct",
          resolveRepositoryEffect,
        })
      case "custom-transaction":
        return createAgentsLifecycleTransactionRunner({
          mode: "custom-transaction",
          runLifecycleTransactionEffect: options.runLifecycleTransactionEffect,
        })
    }
  })()
  const runLifecycleTransactionEffect: RunAgentsServiceLifecycleTransactionEffect = (run) =>
    persistenceLifecycleTransactionEffect(({ auditService, repository }) =>
      run({
        auditService,
        createApprovalRequestIdentity: () => ({
          createdAt: new Date(now().getTime()),
          id: createApprovalRequestId(),
        }),
        createToolInvocationId,
        repository,
      })
    )

  return {
    artifactLinks: options.artifactLinks ?? createAgentArtifactLinkValidator(),
    createApprovalRequestId,
    createArtifactId: options.createArtifactId ?? createAgentArtifactId,
    createPermissionSnapshotId:
      options.createPermissionSnapshotId ?? createAgentPermissionSnapshotId,
    createProfileId: options.createProfileId ?? createAgentProfileId,
    createRunId: options.createRunId ?? createAgentRunId,
    createStepId: options.createStepId ?? createAgentRunStepId,
    createToolInvocationId,
    executionLinks: options.executionLinks ?? createAgentExecutionLinkValidator(),
    now,
    packageName: options.packageName ?? "@repo/agents",
    resolveCursorSigningKeyEffect,
    resolveRepositoryEffect,
    runLifecycleTransactionEffect,
    toolsService: options.tools ?? createToolsService(),
  }
}

function resolveCursorSigningKey(configuredSigningKey: string | undefined): string {
  const signingKey = configuredSigningKey ?? randomBytes(32).toString("base64url")

  if (signingKey.length < 32) {
    throw new AgentsConfigurationError({
      setting: "cursorSigningKey",
    })
  }

  return signingKey
}

type AgentsPersistenceOptionsValidationInput = {
  readonly audit?: unknown
  readonly getRepository?: unknown
  readonly persistenceMode?: unknown
  readonly runLifecycleTransactionEffect?: unknown
}

export function validateAgentsPersistenceOptions(
  options: AgentsPersistenceOptionsValidationInput
): void {
  const persistenceMode = options.persistenceMode

  switch (persistenceMode) {
    case undefined:
    case "database":
      if (
        options.audit !== undefined ||
        options.getRepository !== undefined ||
        options.runLifecycleTransactionEffect !== undefined
      ) {
        throw new TypeError(
          "Agents database persistence does not accept audit, repository, or lifecycle transaction runner overrides. Select direct or custom-transaction persistence explicitly."
        )
      }
      return
    case "direct":
      if (options.runLifecycleTransactionEffect !== undefined) {
        throw new TypeError(
          "Agents direct persistence does not accept a lifecycle transaction runner. Select custom-transaction persistence explicitly."
        )
      }
      if (options.getRepository !== undefined && typeof options.getRepository !== "function") {
        throw new TypeError(
          "Agents direct persistence getRepository must be a repository resolver function."
        )
      }
      return
    case "custom-transaction":
      if (options.audit !== undefined) {
        throw new TypeError(
          "Agents custom-transaction persistence does not accept an audit override. The lifecycle transaction runner must provide its transaction-scoped audit service."
        )
      }
      if (typeof options.runLifecycleTransactionEffect !== "function") {
        throw new TypeError(
          "Agents custom-transaction persistence requires runLifecycleTransactionEffect."
        )
      }
      if (typeof options.getRepository !== "function") {
        throw new TypeError(
          "Agents custom-transaction persistence requires getRepository for root reads and owner validation outside lifecycle transactions."
        )
      }
      return
    default:
      throw new TypeError(`Unsupported Agents persistence mode: ${String(persistenceMode)}.`)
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
