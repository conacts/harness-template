import { Effect } from "effect"

import { agentRunStepAccessResource, requireAgentActionAccessEffect } from "../access.js"
import { recordAgentRunStepRecordedAuditEffect } from "../audit/index.js"
import { AgentsInputError } from "../errors.js"
import type { AgentsServiceDependencies } from "./dependencies.js"
import {
  assertApprovalBelongsToRunEffect,
  assertToolInvocationBelongsToRunEffect,
  getNonTerminalRunRecordEffect,
} from "./records.js"
import { assertContextEffect, assertNonEmptyStringEffect } from "./scope.js"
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
    yield* assertContextEffect(context)
    yield* assertNonEmptyStringEffect(input.title, "title")

    if (input.sequence < 0) {
      return yield* Effect.fail(
        new AgentsInputError({
          field: "sequence",
          message: "Agent run step sequence must be greater than or equal to zero.",
        })
      )
    }

    const timestamps = yield* normalizeStepTimestampsEffect(input, dependencies.now)
    const stepId = dependencies.createStepId()

    if (input.aiGenerationId) {
      const repository = yield* dependencies.resolveRepositoryEffect()
      const run = yield* getNonTerminalRunRecordEffect(
        repository,
        context,
        input.agentRunId,
        "record step"
      )
      yield* requireAgentActionAccessEffect({
        actionId: "agents.run.step.record",
        context,
        repository,
        resource: agentRunStepAccessResource({
          organizationId: run.organizationId,
          workspaceId: run.workspaceId,
        }),
        workspaceId: run.workspaceId,
      })
      yield* dependencies.executionLinks.validateAiGenerationEffect({
        aiGenerationId: input.aiGenerationId,
        organizationId: run.organizationId,
        workspaceId: run.workspaceId,
      })
    }

    const step = yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
      Effect.gen(function* () {
        const run = yield* getNonTerminalRunRecordEffect(
          repository,
          context,
          input.agentRunId,
          "record step"
        )

        yield* requireAgentActionAccessEffect({
          actionId: "agents.run.step.record",
          context,
          repository,
          resource: agentRunStepAccessResource({
            organizationId: run.organizationId,
            workspaceId: run.workspaceId,
          }),
          workspaceId: run.workspaceId,
        })

        yield* assertToolInvocationBelongsToRunEffect(
          repository,
          context,
          input.toolInvocationId ?? null,
          run.id
        )
        yield* assertApprovalBelongsToRunEffect(
          repository,
          context,
          input.approvalRequestId ?? null,
          run.id
        )

        const record = yield* repository.createAgentRunStepEffect({
          agentRunId: run.id,
          aiGenerationId: input.aiGenerationId ?? null,
          approvalRequestId: input.approvalRequestId ?? null,
          completedAt: timestamps.completedAt,
          errorCode: input.errorCode ?? null,
          errorMessage: input.errorMessage ?? null,
          failedAt: timestamps.failedAt,
          id: stepId,
          kind: input.kind,
          metadataJson: input.metadataJson ?? null,
          organizationId: run.organizationId,
          sequence: input.sequence,
          startedAt: timestamps.startedAt,
          status: input.status,
          summary: input.summary ?? null,
          title: input.title,
          toolInvocationId: input.toolInvocationId ?? null,
          workspaceId: run.workspaceId,
        })

        yield* recordAgentRunStepRecordedAuditEffect(auditService, {
          actor: context.actor,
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
