import { Effect } from "effect"

import { recordAgentArtifactRecordedAuditEffect } from "../audit/index.js"
import type { AgentsServiceDependencies } from "./dependencies.js"
import { assertConversationMessageLinkEffect } from "./links.js"
import { getNonTerminalRunRecordEffect } from "./records.js"
import { assertContextEffect, assertNonEmptyStringEffect } from "./scope.js"
import type { AgentOrganizationContext } from "../agents.js"
import type { AgentsService, RecordAgentArtifactInput } from "./types.js"

export function createAgentArtifactOperations(
  dependencies: AgentsServiceDependencies
): Pick<AgentsService, "recordAgentArtifactEffect"> {
  const recordAgentArtifactEffect = Effect.fn("agents.service.recordArtifact")(function* (
    context: AgentOrganizationContext,
    input: RecordAgentArtifactInput
  ) {
    yield* assertContextEffect(context)
    yield* assertNonEmptyStringEffect(input.artifactType, "artifactType")
    yield* assertNonEmptyStringEffect(input.resourceType, "resourceType")
    yield* assertNonEmptyStringEffect(input.resourceId, "resourceId")

    const repository = yield* dependencies.resolveRepositoryEffect()
    const run = yield* getNonTerminalRunRecordEffect(
      repository,
      context,
      input.agentRunId,
      "record artifact"
    )

    yield* assertConversationMessageLinkEffect(
      repository,
      context,
      input.conversationMessageId ?? null,
      run.conversationId
    )

    const artifact = yield* repository.createAgentArtifactEffect({
      agentRunId: run.id,
      artifactType: input.artifactType,
      conversationMessageId: input.conversationMessageId ?? null,
      documentId: input.documentId ?? null,
      id: dependencies.createArtifactId(),
      label: input.label ?? null,
      metadataJson: input.metadataJson ?? null,
      organizationId: run.organizationId,
      resourceId: input.resourceId,
      resourceType: input.resourceType,
      storageObjectId: input.storageObjectId ?? null,
      workspaceId: run.workspaceId,
    })

    yield* recordAgentArtifactRecordedAuditEffect(dependencies.auditService, {
      actor: context.actor,
      artifact,
    })

    return artifact
  })

  return {
    recordAgentArtifactEffect,
  }
}
