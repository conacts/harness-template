import { Effect } from "effect"

import { agentRunStepAccessResource, requireAgentActionAccessEffect } from "../access.js"
import { recordAgentRunStepRecordedAuditEffect } from "../audit/index.js"
import { AgentsInputError } from "../errors.js"
import type { AgentsServiceDependencies } from "./dependencies.js"
import { snapshotAgentJsonObject } from "./json.js"
import {
  assertApprovalBelongsToRunEffect,
  assertToolInvocationBelongsToRunEffect,
  getNonTerminalRunRecordEffect,
} from "./records.js"
import {
  assertContextEffect,
  assertNonEmptyStringEffect,
  snapshotAgentOrganizationContext,
} from "./scope.js"
import { normalizeStepTimestampsEffect } from "./status.js"
import type { AgentOrganizationContext } from "../agents.js"
import type { AgentsService, RecordAgentStepInput } from "./types.js"

export function createAgentStepOperations(
  dependencies: AgentsServiceDependencies
): Pick<AgentsService, "getNextAgentRunStepSequenceEffect" | "recordAgentStepEffect"> {
  const getNextAgentRunStepSequenceEffect = Effect.fn("agents.service.getNextRunStepSequence")(
    function* (context: AgentOrganizationContext, input: { readonly agentRunId: string }) {
      yield* assertContextEffect(context)

      const repository = yield* dependencies.resolveRepositoryEffect()
      const run = yield* getNonTerminalRunRecordEffect(
        repository,
        context,
        input.agentRunId,
        "allocate step sequence"
      )
      const maxSequence = yield* repository.findMaxAgentRunStepSequenceEffect({
        agentRunId: run.id,
        organizationId: run.organizationId,
      })

      return (maxSequence ?? -1) + 1
    }
  )

  const recordAgentStepEffect = Effect.fn("agents.service.recordStep")(function* (
    context: AgentOrganizationContext,
    input: RecordAgentStepInput
  ) {
    const preparedContext = snapshotAgentOrganizationContext(context)
    const capturedInput = {
      agentRunId: input.agentRunId,
      aiGenerationId: input.aiGenerationId ?? null,
      approvalRequestId: input.approvalRequestId ?? null,
      completedAt: snapshotOptionalDate(input.completedAt),
      errorCode: input.errorCode ?? null,
      errorMessage: input.errorMessage ?? null,
      failedAt: snapshotOptionalDate(input.failedAt),
      kind: input.kind,
      metadataJson: snapshotAgentJsonObject(input.metadataJson ?? null),
      sequence: input.sequence,
      startedAt: snapshotOptionalDate(input.startedAt),
      status: input.status,
      summary: input.summary ?? null,
      title: input.title,
      toolInvocationId: input.toolInvocationId ?? null,
    } satisfies RecordAgentStepInput

    yield* assertContextEffect(preparedContext)
    yield* assertNonEmptyStringEffect(capturedInput.title, "title")

    if (capturedInput.sequence < 0) {
      return yield* Effect.fail(
        new AgentsInputError({
          field: "sequence",
          message: "Agent run step sequence must be greater than or equal to zero.",
        })
      )
    }

    const timestamps = yield* normalizeStepTimestampsEffect(
      capturedInput,
      () => new Date(dependencies.now().getTime())
    )
    const preparedInput = {
      ...capturedInput,
      completedAt: timestamps.completedAt,
      failedAt: timestamps.failedAt,
      startedAt: timestamps.startedAt,
    }
    const stepId = dependencies.createStepId()

    if (preparedInput.aiGenerationId !== null && preparedInput.aiGenerationId.length > 0) {
      const repository = yield* dependencies.resolveRepositoryEffect()
      const run = yield* getNonTerminalRunRecordEffect(
        repository,
        preparedContext,
        preparedInput.agentRunId,
        "record step"
      )
      yield* requireAgentActionAccessEffect({
        actionId: "agents.run.step.record",
        context: preparedContext,
        repository,
        resource: agentRunStepAccessResource({
          organizationId: run.organizationId,
          workspaceId: run.workspaceId,
        }),
        workspaceId: run.workspaceId,
      })
      yield* dependencies.executionLinks.validateAiGenerationEffect({
        aiGenerationId: preparedInput.aiGenerationId,
        organizationId: run.organizationId,
        workspaceId: run.workspaceId,
      })
    }

    const step = yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
      Effect.gen(function* () {
        const run = yield* getNonTerminalRunRecordEffect(
          repository,
          preparedContext,
          preparedInput.agentRunId,
          "record step"
        )

        yield* requireAgentActionAccessEffect({
          actionId: "agents.run.step.record",
          context: preparedContext,
          repository,
          resource: agentRunStepAccessResource({
            organizationId: run.organizationId,
            workspaceId: run.workspaceId,
          }),
          workspaceId: run.workspaceId,
        })

        yield* assertToolInvocationBelongsToRunEffect(
          repository,
          preparedContext,
          preparedInput.toolInvocationId ?? null,
          run.id
        )
        yield* assertApprovalBelongsToRunEffect(
          repository,
          preparedContext,
          preparedInput.approvalRequestId ?? null,
          run.id
        )

        const record = yield* repository.createAgentRunStepEffect({
          agentRunId: run.id,
          aiGenerationId: preparedInput.aiGenerationId ?? null,
          approvalRequestId: preparedInput.approvalRequestId ?? null,
          completedAt: preparedInput.completedAt,
          errorCode: preparedInput.errorCode ?? null,
          errorMessage: preparedInput.errorMessage ?? null,
          failedAt: preparedInput.failedAt,
          id: stepId,
          kind: preparedInput.kind,
          metadataJson: preparedInput.metadataJson ?? null,
          organizationId: run.organizationId,
          sequence: preparedInput.sequence,
          startedAt: preparedInput.startedAt,
          status: preparedInput.status,
          summary: preparedInput.summary ?? null,
          title: preparedInput.title,
          toolInvocationId: preparedInput.toolInvocationId ?? null,
          workspaceId: run.workspaceId,
        })

        yield* recordAgentRunStepRecordedAuditEffect(auditService, {
          actor: preparedContext.actor,
          step: record,
        })

        return record
      })
    )

    return step
  })

  return {
    getNextAgentRunStepSequenceEffect,
    recordAgentStepEffect,
  }
}

function snapshotOptionalDate(value: Date | null | undefined): Date | null | undefined {
  return value instanceof Date ? new Date(value.getTime()) : value
}
