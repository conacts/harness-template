import { Effect } from "effect"

import { agentArtifactAccessResource, requireAgentActionAccessEffect } from "../access.js"
import { recordAgentArtifactRecordedAuditEffect } from "../audit/index.js"
import type { AgentsServiceDependencies } from "./dependencies.js"
import { assertChatMessageLinkEffect } from "./links.js"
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

    yield* requireAgentActionAccessEffect({
      actionId: "agents.artifact.record",
      context,
      repository,
      resource: agentArtifactAccessResource({
        organizationId: run.organizationId,
        workspaceId: run.workspaceId,
      }),
      workspaceId: run.workspaceId,
    })

    yield* assertChatMessageLinkEffect(repository, context, input.chatMessageId ?? null, run.chatId)

    yield* dependencies.artifactLinks.validateEffect({
      authorization: context.authorization,
      documentId: input.documentId,
      organizationId: run.organizationId,
      resourceId: input.resourceId,
      resourceType: input.resourceType,
      storageObjectId: input.storageObjectId,
      workspaceId: run.workspaceId,
    })

    const artifactId = dependencies.createArtifactId()

    const artifact = yield* dependencies.runLifecycleTransactionEffect(
      ({ auditService, repository }) =>
        Effect.gen(function* () {
          const run = yield* getNonTerminalRunRecordEffect(
            repository,
            context,
            input.agentRunId,
            "record artifact"
          )

          yield* requireAgentActionAccessEffect({
            actionId: "agents.artifact.record",
            context,
            repository,
            resource: agentArtifactAccessResource({
              organizationId: run.organizationId,
              workspaceId: run.workspaceId,
            }),
            workspaceId: run.workspaceId,
          })

          yield* assertChatMessageLinkEffect(
            repository,
            context,
            input.chatMessageId ?? null,
            run.chatId
          )

          const record = yield* repository.createAgentArtifactEffect({
            agentRunId: run.id,
            artifactType: input.artifactType,
            chatMessageId: input.chatMessageId ?? null,
            documentId: input.documentId ?? null,
            id: artifactId,
            label: input.label ?? null,
            metadataJson: input.metadataJson ?? null,
            organizationId: run.organizationId,
            resourceId: input.resourceId,
            resourceType: input.resourceType,
            storageObjectId: input.storageObjectId ?? null,
            workspaceId: run.workspaceId,
          })

          yield* recordAgentArtifactRecordedAuditEffect(auditService, {
            actor: context.actor,
            artifact: record,
          })

          return record
        })
    )

    return artifact
  })

  return {
    recordAgentArtifactEffect,
  }
}
