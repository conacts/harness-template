import { Effect } from "effect"

import { agentArtifactAccessResource, requireAgentActionAccessEffect } from "../access.js"
import { recordAgentArtifactRecordedAuditEffect } from "../audit/index.js"
import type { AgentsServiceDependencies } from "./dependencies.js"
import { snapshotAgentJsonObject } from "./json.js"
import { assertChatMessageLinkEffect } from "./links.js"
import { getNonTerminalRunRecordEffect } from "./records.js"
import {
  assertContextEffect,
  assertNonEmptyStringEffect,
  snapshotAgentOrganizationContext,
} from "./scope.js"
import type { AgentOrganizationContext } from "../agents.js"
import type { AgentsService, RecordAgentArtifactInput } from "./types.js"

export function createAgentArtifactOperations(
  dependencies: AgentsServiceDependencies
): Pick<AgentsService, "recordAgentArtifactEffect"> {
  const recordAgentArtifactEffect = Effect.fn("agents.service.recordArtifact")(function* (
    context: AgentOrganizationContext,
    input: RecordAgentArtifactInput
  ) {
    const preparedContext = snapshotAgentOrganizationContext(context)
    const preparedInput = {
      agentRunId: input.agentRunId,
      artifactType: input.artifactType,
      chatMessageId: input.chatMessageId ?? null,
      documentId: input.documentId ?? null,
      label: input.label ?? null,
      metadataJson: snapshotAgentJsonObject(input.metadataJson ?? null),
      resourceId: input.resourceId,
      resourceType: input.resourceType,
      storageObjectId: input.storageObjectId ?? null,
    } satisfies RecordAgentArtifactInput

    yield* assertContextEffect(preparedContext)
    yield* assertNonEmptyStringEffect(preparedInput.artifactType, "artifactType")
    yield* assertNonEmptyStringEffect(preparedInput.resourceType, "resourceType")
    yield* assertNonEmptyStringEffect(preparedInput.resourceId, "resourceId")

    const resolvedRepository = yield* dependencies.resolveRepositoryEffect()
    const currentRun = yield* getNonTerminalRunRecordEffect(
      resolvedRepository,
      preparedContext,
      preparedInput.agentRunId,
      "record artifact"
    )

    yield* requireAgentActionAccessEffect({
      actionId: "agents.artifact.record",
      context: preparedContext,
      repository: resolvedRepository,
      resource: agentArtifactAccessResource({
        organizationId: currentRun.organizationId,
        workspaceId: currentRun.workspaceId,
      }),
      workspaceId: currentRun.workspaceId,
    })

    yield* assertChatMessageLinkEffect(
      resolvedRepository,
      preparedContext,
      preparedInput.chatMessageId ?? null,
      currentRun.chatId
    )

    yield* dependencies.artifactLinks.validateEffect({
      authorization: preparedContext.authorization,
      documentId: preparedInput.documentId,
      organizationId: currentRun.organizationId,
      resourceId: preparedInput.resourceId,
      resourceType: preparedInput.resourceType,
      storageObjectId: preparedInput.storageObjectId,
      workspaceId: currentRun.workspaceId,
    })

    const artifactId = dependencies.createArtifactId()

    const artifact = yield* dependencies.runLifecycleTransactionEffect(
      ({ auditService, repository }) =>
        Effect.gen(function* () {
          const run = yield* getNonTerminalRunRecordEffect(
            repository,
            preparedContext,
            preparedInput.agentRunId,
            "record artifact"
          )

          yield* requireAgentActionAccessEffect({
            actionId: "agents.artifact.record",
            context: preparedContext,
            repository,
            resource: agentArtifactAccessResource({
              organizationId: run.organizationId,
              workspaceId: run.workspaceId,
            }),
            workspaceId: run.workspaceId,
          })

          const record = yield* repository.createAgentArtifactEffect({
            agentRunId: run.id,
            artifactType: preparedInput.artifactType,
            chatMessageId: preparedInput.chatMessageId ?? null,
            documentId: preparedInput.documentId ?? null,
            id: artifactId,
            label: preparedInput.label ?? null,
            metadataJson: preparedInput.metadataJson ?? null,
            organizationId: run.organizationId,
            resourceId: preparedInput.resourceId,
            resourceType: preparedInput.resourceType,
            storageObjectId: preparedInput.storageObjectId ?? null,
            workspaceId: run.workspaceId,
          })

          yield* recordAgentArtifactRecordedAuditEffect(auditService, {
            actor: preparedContext.actor,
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
