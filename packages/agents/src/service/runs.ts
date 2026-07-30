import { Effect } from "effect"

import {
  agentRunAccessResource,
  permissionKeysToAccessRequirementsEffect,
  requireAgentActionAccessEffect,
  requireAgentPermissionDelegationEffect,
} from "../access.js"
import {
  agentProfileResourceType,
  agentRunResourceType,
  type AgentOrganizationContext,
} from "../agents.js"
import {
  recordAgentRunCanceledAuditEffect,
  recordAgentRunCompletedAuditEffect,
  recordAgentRunFailedAuditEffect,
  recordAgentRunStartedAuditEffect,
} from "../audit/index.js"
import { AgentsInputError, AgentsStateError } from "../errors.js"
import type { AgentsServiceDependencies } from "./dependencies.js"
import { snapshotAgentJsonObject } from "./json.js"
import { resolveChatLinkScopeEffect } from "./links.js"
import {
  getNonTerminalRunRecordEffect,
  getOptionalProfileEffect,
  getRunRecordEffect,
} from "./records.js"
import {
  assertContextEffect,
  assertNonEmptyStringEffect,
  assertRecordWorkspaceScopeEffect,
  assertWorkspaceInputMatchesContextEffect,
  snapshotAgentOrganizationContext,
} from "./scope.js"
import { normalizeLimit, updateRunStatusOrNotFoundEffect } from "./status.js"
import { getToolDescriptorEffect } from "./tool-policy.js"
import type {
  AgentsService,
  CancelAgentRunInput,
  CompleteAgentRunInput,
  FailAgentRunInput,
  ListAgentRunsInput,
  StartAgentRunInput,
  StartAgentRunResult,
} from "./types.js"
import { decodeAgentRunCursorEffect, encodeAgentRunCursor } from "./run-page-cursor.js"

const defaultRunListLimit = 100
const maxRunListLimit = 500

export function createAgentRunOperations(
  dependencies: AgentsServiceDependencies
): Pick<
  AgentsService,
  | "cancelAgentRunEffect"
  | "completeAgentRunEffect"
  | "failAgentRunEffect"
  | "getAgentRunEffect"
  | "listAgentRunsEffect"
  | "listAgentRunsPageEffect"
  | "startAgentRunEffect"
> {
  const startAgentRunEffect = Effect.fn("agents.service.startRun")(function* (
    context: AgentOrganizationContext,
    input: StartAgentRunInput
  ) {
    const preparedContext = snapshotAgentOrganizationContext(context)
    const preparedInput = snapshotStartAgentRunInput(input)

    yield* assertContextEffect(preparedContext)
    yield* assertNonEmptyStringEffect(preparedInput.objective, "objective")

    const rootRepository = yield* dependencies.resolveRepositoryEffect()
    const linkScope = yield* resolveChatLinkScopeEffect(
      rootRepository,
      preparedContext,
      preparedInput
    )

    yield* requireAgentActionAccessEffect({
      actionId: "agents.run.start",
      context: preparedContext,
      repository: rootRepository,
      resource: agentRunAccessResource({
        organizationId: preparedContext.organizationId,
        workspaceId: linkScope.workspaceId,
      }),
      workspaceId: linkScope.workspaceId,
    })

    const allowedToolIds = preparedInput.allowedToolIds ?? []
    const delegatedPermissionRequirements = yield* permissionKeysToAccessRequirementsEffect(
      preparedInput.permissions ?? []
    )
    const allowedToolDescriptors = yield* Effect.all(
      allowedToolIds.map((toolId) => getToolDescriptorEffect(dependencies.toolsService, toolId))
    )
    const startedAt = new Date(dependencies.now().getTime())
    const runId = dependencies.createRunId()
    const permissionSnapshotId = dependencies.createPermissionSnapshotId()

    return yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
      Effect.gen(function* () {
        const profile = yield* getOptionalProfileEffect(
          repository,
          preparedContext,
          preparedInput.agentProfileId ?? null
        )

        if (profile && profile.status !== "active") {
          return yield* Effect.fail(
            new AgentsStateError({
              action: "start run from",
              resourceId: profile.id,
              resourceType: agentProfileResourceType,
              status: profile.status,
            })
          )
        }

        const modelProfile = preparedInput.modelProfile ?? profile?.defaultModelProfile ?? null

        yield* requireAgentActionAccessEffect({
          actionId: "agents.run.start",
          context: preparedContext,
          repository,
          resource: agentRunAccessResource({
            organizationId: preparedContext.organizationId,
            workspaceId: linkScope.workspaceId,
          }),
          workspaceId: linkScope.workspaceId,
        })

        yield* requireAgentPermissionDelegationEffect({
          context: preparedContext,
          repository,
          requirements: [
            ...delegatedPermissionRequirements,
            ...allowedToolDescriptors.flatMap((descriptor) => descriptor.requiredPermissions),
          ],
          workspaceId: linkScope.workspaceId,
        })

        if (modelProfile === null || modelProfile.length === 0) {
          return yield* Effect.fail(
            new AgentsInputError({
              field: "modelProfile",
              message:
                "Agent run modelProfile is required when no profile default model is available.",
            })
          )
        }

        yield* assertNonEmptyStringEffect(modelProfile, "modelProfile")

        const run = yield* repository.createAgentRunEffect({
          agentProfileId: profile?.id ?? null,
          allowedToolIdsJson: allowedToolIds,
          budgetJson: preparedInput.budgetJson ?? null,
          chatId: linkScope.chatId,
          chatStreamId: preparedInput.chatStreamId ?? null,
          correlationId: preparedInput.correlationId ?? preparedContext.correlationId ?? null,
          id: runId,
          idempotencyKey: preparedInput.idempotencyKey ?? null,
          initiatingActorId: preparedContext.actor.id ?? null,
          initiatingActorType: preparedContext.actor.type,
          modelProfile,
          objective: preparedInput.objective,
          organizationId: preparedContext.organizationId,
          origin: preparedInput.origin,
          policyJson: preparedInput.policyJson ?? null,
          requestId: preparedInput.requestId ?? preparedContext.requestId ?? null,
          startedAt,
          triggerMessageId: preparedInput.triggerMessageId ?? null,
          workflowRunId: preparedInput.workflowRunId ?? null,
          workspaceId: linkScope.workspaceId,
        })
        const permissionSnapshot = yield* repository.createAgentPermissionSnapshotEffect({
          actorId: preparedContext.actor.id ?? null,
          actorType: preparedContext.actor.type,
          agentRunId: run.id,
          allowedToolIdsJson: allowedToolIds,
          approvalPolicyJson: preparedInput.approvalPolicyJson ?? null,
          budgetJson: preparedInput.budgetJson ?? null,
          id: permissionSnapshotId,
          organizationId: preparedContext.organizationId,
          permissionsJson: preparedInput.permissions ?? [],
          workspaceId: run.workspaceId,
        })

        yield* recordAgentRunStartedAuditEffect(auditService, {
          actor: preparedContext.actor,
          run,
        })

        return {
          permissionSnapshot,
          run,
        } satisfies StartAgentRunResult
      })
    )
  })

  const getAgentRunEffect = Effect.fn("agents.service.getRun")(function* (
    context: AgentOrganizationContext,
    input: { readonly agentRunId: string }
  ) {
    yield* assertContextEffect(context)
    const repository = yield* dependencies.resolveRepositoryEffect()
    const run = yield* getRunRecordEffect(repository, context, input.agentRunId)

    yield* requireAgentActionAccessEffect({
      actionId: "agents.run.get",
      context,
      repository,
      resource: agentRunAccessResource({
        id: run.id,
        organizationId: run.organizationId,
        workspaceId: run.workspaceId,
      }),
      workspaceId: run.workspaceId,
    })

    yield* assertRecordWorkspaceScopeEffect(context, {
      resourceId: run.id,
      resourceType: agentRunResourceType,
      workspaceId: run.workspaceId,
    })

    return run
  })

  const listAgentRunsPageEffect = Effect.fn("agents.service.listRunPage")(function* (
    context: AgentOrganizationContext,
    input: ListAgentRunsInput = {}
  ) {
    const cursorSigningKey = yield* dependencies.resolveCursorSigningKeyEffect()
    yield* assertContextEffect(context)
    const repository = yield* dependencies.resolveRepositoryEffect()
    const limit = normalizeLimit(input.limit, defaultRunListLimit, maxRunListLimit)
    const workspaceId =
      input.workspaceId === undefined ? (context.workspaceId ?? undefined) : input.workspaceId

    if (workspaceId !== undefined) {
      yield* assertWorkspaceInputMatchesContextEffect(context, workspaceId)
    }

    yield* requireAgentActionAccessEffect({
      actionId: "agents.runs.list",
      context,
      repository,
      resource: agentRunAccessResource({
        organizationId: context.organizationId,
        workspaceId: workspaceId ?? null,
      }),
      workspaceId: workspaceId ?? null,
    })

    const cursorScope = {
      organizationId: context.organizationId,
      status: input.status,
      workspaceId,
    }
    const cursor =
      input.cursor !== undefined
        ? yield* decodeAgentRunCursorEffect(input.cursor, cursorScope, cursorSigningKey)
        : undefined
    const page = yield* repository.listAgentRunsPageEffect({
      cursor,
      limit,
      organizationId: context.organizationId,
      status: input.status,
      workspaceId,
    })

    return {
      nextCursor: page.nextAnchor
        ? encodeAgentRunCursor(page.nextAnchor, cursorScope, cursorSigningKey)
        : null,
      runs: page.runs,
      total: page.total,
    }
  })
  const listAgentRunsEffect = Effect.fn("agents.service.listRuns")(
    (context: AgentOrganizationContext, input: ListAgentRunsInput = {}) =>
      Effect.map(listAgentRunsPageEffect(context, input), (page) => page.runs)
  )

  const completeAgentRunEffect = Effect.fn("agents.service.completeRun")(function* (
    context: AgentOrganizationContext,
    input: CompleteAgentRunInput
  ) {
    const preparedContext = snapshotAgentOrganizationContext(context)
    const agentRunId = input.agentRunId
    const completedAt = new Date(dependencies.now().getTime())

    return yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
      Effect.gen(function* () {
        const run = yield* getNonTerminalRunRecordEffect(
          repository,
          preparedContext,
          agentRunId,
          "complete"
        )

        yield* requireAgentActionAccessEffect({
          actionId: "agents.run.complete",
          context: preparedContext,
          repository,
          resource: agentRunAccessResource({
            id: run.id,
            organizationId: run.organizationId,
            workspaceId: run.workspaceId,
          }),
          workspaceId: run.workspaceId,
        })

        const updated = yield* updateRunStatusOrNotFoundEffect(repository, preparedContext, {
          agentRunId: run.id,
          values: {
            completedAt,
            errorCode: null,
            errorMessage: null,
            startedAt: run.startedAt,
            status: "completed",
          },
        })

        yield* recordAgentRunCompletedAuditEffect(auditService, {
          actor: preparedContext.actor,
          run: updated,
        })

        return updated
      })
    )
  })

  const failAgentRunEffect = Effect.fn("agents.service.failRun")(function* (
    context: AgentOrganizationContext,
    input: FailAgentRunInput
  ) {
    const preparedContext = snapshotAgentOrganizationContext(context)
    const preparedInput = {
      agentRunId: input.agentRunId,
      errorCode: input.errorCode ?? null,
      errorMessage: input.errorMessage,
    } satisfies FailAgentRunInput

    yield* assertNonEmptyStringEffect(preparedInput.errorMessage, "errorMessage")

    const failedAt = new Date(dependencies.now().getTime())

    return yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
      Effect.gen(function* () {
        const run = yield* getNonTerminalRunRecordEffect(
          repository,
          preparedContext,
          preparedInput.agentRunId,
          "fail"
        )

        yield* requireAgentActionAccessEffect({
          actionId: "agents.run.fail",
          context: preparedContext,
          repository,
          resource: agentRunAccessResource({
            id: run.id,
            organizationId: run.organizationId,
            workspaceId: run.workspaceId,
          }),
          workspaceId: run.workspaceId,
        })

        const updated = yield* updateRunStatusOrNotFoundEffect(repository, preparedContext, {
          agentRunId: run.id,
          values: {
            errorCode: preparedInput.errorCode ?? null,
            errorMessage: preparedInput.errorMessage,
            failedAt,
            startedAt: run.startedAt,
            status: "failed",
          },
        })

        yield* recordAgentRunFailedAuditEffect(auditService, {
          actor: preparedContext.actor,
          run: updated,
        })

        return updated
      })
    )
  })

  const cancelAgentRunEffect = Effect.fn("agents.service.cancelRun")(function* (
    context: AgentOrganizationContext,
    input: CancelAgentRunInput
  ) {
    const preparedContext = snapshotAgentOrganizationContext(context)
    const preparedInput = {
      agentRunId: input.agentRunId,
      errorCode: input.errorCode ?? null,
      errorMessage: input.errorMessage ?? null,
    } satisfies CancelAgentRunInput
    const canceledAt = new Date(dependencies.now().getTime())

    return yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
      Effect.gen(function* () {
        const run = yield* getNonTerminalRunRecordEffect(
          repository,
          preparedContext,
          preparedInput.agentRunId,
          "cancel"
        )

        yield* requireAgentActionAccessEffect({
          actionId: "agents.run.cancel",
          context: preparedContext,
          repository,
          resource: agentRunAccessResource({
            id: run.id,
            organizationId: run.organizationId,
            workspaceId: run.workspaceId,
          }),
          workspaceId: run.workspaceId,
        })

        const updated = yield* updateRunStatusOrNotFoundEffect(repository, preparedContext, {
          agentRunId: run.id,
          values: {
            canceledAt,
            errorCode: preparedInput.errorCode ?? null,
            errorMessage: preparedInput.errorMessage ?? null,
            startedAt: run.startedAt,
            status: "canceled",
          },
        })

        yield* recordAgentRunCanceledAuditEffect(auditService, {
          actor: preparedContext.actor,
          run: updated,
        })

        return updated
      })
    )
  })

  return {
    cancelAgentRunEffect,
    completeAgentRunEffect,
    failAgentRunEffect,
    getAgentRunEffect,
    listAgentRunsEffect,
    listAgentRunsPageEffect,
    startAgentRunEffect,
  }
}

function snapshotStartAgentRunInput(input: StartAgentRunInput): StartAgentRunInput {
  return {
    agentProfileId: input.agentProfileId ?? null,
    allowedToolIds: [...(input.allowedToolIds ?? [])],
    approvalPolicyJson: snapshotAgentJsonObject(input.approvalPolicyJson ?? null),
    budgetJson: snapshotAgentJsonObject(input.budgetJson ?? null),
    chatId: input.chatId ?? null,
    chatStreamId: input.chatStreamId ?? null,
    correlationId: input.correlationId ?? null,
    idempotencyKey: input.idempotencyKey ?? null,
    modelProfile: input.modelProfile ?? null,
    objective: input.objective,
    origin: input.origin,
    permissions: [...(input.permissions ?? [])],
    policyJson: snapshotAgentJsonObject(input.policyJson ?? null),
    requestId: input.requestId ?? null,
    triggerMessageId: input.triggerMessageId ?? null,
    workflowRunId: input.workflowRunId ?? null,
    workspaceId: input.workspaceId ?? null,
  }
}
