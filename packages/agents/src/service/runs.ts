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
  | "startAgentRunEffect"
> {
  const startAgentRunEffect = Effect.fn("agents.service.startRun")(function* (
    context: AgentOrganizationContext,
    input: StartAgentRunInput
  ) {
    yield* assertContextEffect(context)
    yield* assertNonEmptyStringEffect(input.objective, "objective")

    const startedAt = dependencies.now()
    const allowedToolIds = input.allowedToolIds ?? []
    const runId = dependencies.createRunId()
    const permissionSnapshotId = dependencies.createPermissionSnapshotId()

    return yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
      Effect.gen(function* () {
        const profile = yield* getOptionalProfileEffect(
          repository,
          context,
          input.agentProfileId ?? null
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

        const linkScope = yield* resolveChatLinkScopeEffect(repository, context, input)
        const modelProfile = input.modelProfile ?? profile?.defaultModelProfile ?? null

        yield* requireAgentActionAccessEffect({
          actionId: "agents.run.start",
          context,
          repository,
          resource: agentRunAccessResource({
            organizationId: context.organizationId,
            workspaceId: linkScope.workspaceId,
          }),
          workspaceId: linkScope.workspaceId,
        })

        const delegatedPermissionRequirements = yield* permissionKeysToAccessRequirementsEffect(
          input.permissions ?? []
        )
        const allowedToolDescriptors = yield* Effect.all(
          allowedToolIds.map((toolId) => getToolDescriptorEffect(dependencies.toolsService, toolId))
        )

        yield* requireAgentPermissionDelegationEffect({
          context,
          repository,
          requirements: [
            ...delegatedPermissionRequirements,
            ...allowedToolDescriptors.flatMap((descriptor) => descriptor.requiredPermissions),
          ],
          workspaceId: linkScope.workspaceId,
        })

        if (!modelProfile) {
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
          budgetJson: input.budgetJson ?? null,
          chatId: linkScope.chatId,
          chatStreamId: input.chatStreamId ?? null,
          correlationId: input.correlationId ?? context.correlationId ?? null,
          id: runId,
          idempotencyKey: input.idempotencyKey ?? null,
          initiatingActorId: context.actor.id ?? null,
          initiatingActorType: context.actor.type,
          modelProfile,
          objective: input.objective,
          organizationId: context.organizationId,
          origin: input.origin,
          policyJson: input.policyJson ?? null,
          requestId: input.requestId ?? context.requestId ?? null,
          startedAt,
          triggerMessageId: input.triggerMessageId ?? null,
          workflowRunId: input.workflowRunId ?? null,
          workspaceId: linkScope.workspaceId,
        })
        const permissionSnapshot = yield* repository.createAgentPermissionSnapshotEffect({
          actorId: context.actor.id ?? null,
          actorType: context.actor.type,
          agentRunId: run.id,
          allowedToolIdsJson: allowedToolIds,
          approvalPolicyJson: input.approvalPolicyJson ?? null,
          budgetJson: input.budgetJson ?? null,
          id: permissionSnapshotId,
          organizationId: context.organizationId,
          permissionsJson: input.permissions ?? [],
          workspaceId: run.workspaceId,
        })

        yield* recordAgentRunStartedAuditEffect(auditService, {
          actor: context.actor,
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

  const listAgentRunsEffect = Effect.fn("agents.service.listRuns")(function* (
    context: AgentOrganizationContext,
    input: ListAgentRunsInput = {}
  ) {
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

    return yield* repository.listAgentRunsEffect({
      limit,
      organizationId: context.organizationId,
      status: input.status,
      workspaceId,
    })
  })

  const completeAgentRunEffect = Effect.fn("agents.service.completeRun")(function* (
    context: AgentOrganizationContext,
    input: CompleteAgentRunInput
  ) {
    const completedAt = dependencies.now()

    return yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
      Effect.gen(function* () {
        const run = yield* getNonTerminalRunRecordEffect(
          repository,
          context,
          input.agentRunId,
          "complete"
        )

        yield* requireAgentActionAccessEffect({
          actionId: "agents.run.complete",
          context,
          repository,
          resource: agentRunAccessResource({
            id: run.id,
            organizationId: run.organizationId,
            workspaceId: run.workspaceId,
          }),
          workspaceId: run.workspaceId,
        })

        const updated = yield* updateRunStatusOrNotFoundEffect(repository, context, {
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
          actor: context.actor,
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
    yield* assertNonEmptyStringEffect(input.errorMessage, "errorMessage")

    const failedAt = dependencies.now()

    return yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
      Effect.gen(function* () {
        const run = yield* getNonTerminalRunRecordEffect(
          repository,
          context,
          input.agentRunId,
          "fail"
        )

        yield* requireAgentActionAccessEffect({
          actionId: "agents.run.fail",
          context,
          repository,
          resource: agentRunAccessResource({
            id: run.id,
            organizationId: run.organizationId,
            workspaceId: run.workspaceId,
          }),
          workspaceId: run.workspaceId,
        })

        const updated = yield* updateRunStatusOrNotFoundEffect(repository, context, {
          agentRunId: run.id,
          values: {
            errorCode: input.errorCode ?? null,
            errorMessage: input.errorMessage,
            failedAt,
            startedAt: run.startedAt,
            status: "failed",
          },
        })

        yield* recordAgentRunFailedAuditEffect(auditService, {
          actor: context.actor,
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
    const canceledAt = dependencies.now()

    return yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
      Effect.gen(function* () {
        const run = yield* getNonTerminalRunRecordEffect(
          repository,
          context,
          input.agentRunId,
          "cancel"
        )

        yield* requireAgentActionAccessEffect({
          actionId: "agents.run.cancel",
          context,
          repository,
          resource: agentRunAccessResource({
            id: run.id,
            organizationId: run.organizationId,
            workspaceId: run.workspaceId,
          }),
          workspaceId: run.workspaceId,
        })

        const updated = yield* updateRunStatusOrNotFoundEffect(repository, context, {
          agentRunId: run.id,
          values: {
            canceledAt,
            errorCode: input.errorCode ?? null,
            errorMessage: input.errorMessage ?? null,
            startedAt: run.startedAt,
            status: "canceled",
          },
        })

        yield* recordAgentRunCanceledAuditEffect(auditService, {
          actor: context.actor,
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
    startAgentRunEffect,
  }
}
