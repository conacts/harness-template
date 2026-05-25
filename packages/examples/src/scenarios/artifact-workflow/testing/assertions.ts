import assert from "node:assert/strict"

import { agentAuditActions } from "@repo/agents"
import { documentAuditActions } from "@repo/documents"
import { evidenceAuditActions } from "@repo/evidence"
import { exportAuditActions } from "@repo/exports"
import { workspaceAuditActions } from "@repo/workspaces"

import { createExampleResourceKey } from "../../../resolved-examples/index.js"
import type { MaterializedArtifactWorkflow } from "./materialize.js"
import type { MaterializedArtifactWorkflowReadback } from "./readback.js"

const chatAuditActionValues = {
  chatCreated: "chat.created",
  messagePosted: "chat.message.posted",
  participantAdded: "chat.participant.added",
  streamCompleted: "chat.stream.completed",
  streamStarted: "chat.stream.started",
} as const

export function assertMaterializedArtifactWorkflow(input: {
  readonly auditActions: readonly string[]
  readonly materialized: MaterializedArtifactWorkflow
  readonly persisted: MaterializedArtifactWorkflowReadback
}): void {
  assert.deepEqual(
    {
      contractVersion: input.materialized.resolvedExample.contractVersion,
      kind: input.materialized.resolvedExample.kind,
      name: input.materialized.resolvedExample.name,
    },
    {
      contractVersion: 1,
      kind: "resolved_example",
      name: "artifact-workflow",
    }
  )
  assert.equal(
    input.materialized.resolvedExample.graph.primaryResourceKey,
    createExampleResourceKey("workspace", input.materialized.workspace.id)
  )
  assert.deepEqual(input.materialized.resolvedExample.graph.documentIds, [
    input.materialized.document.id,
  ])
  assert.deepEqual(input.materialized.resolvedExample.graph.evidenceClaimIds, [
    input.materialized.evidenceClaim.id,
  ])
  assert.deepEqual(input.materialized.resolvedExample.graph.exportArtifactIds, [
    input.materialized.exportArtifact.id,
  ])
  assert.deepEqual(input.materialized.resolvedExample.graph.agentRunIds, [
    input.materialized.agentRun.id,
  ])
  assert.deepEqual(input.materialized.resolvedExample.graph.chatIds, [input.materialized.chat.id])
  assertGraphIncludesMaterializedAgentChatRows(input.materialized)

  assert.equal(input.persisted.workspace.id, input.materialized.workspace.id)
  assert.equal(input.persisted.document.id, input.materialized.document.id)
  assert.equal(input.persisted.chunks.length, input.materialized.documentChunks.length)
  assert.equal(input.persisted.claimBundle.citationCount, 1)
  assert.equal(input.persisted.exportArtifact.status, "completed")
  assert.equal(input.persisted.exportStorageObject.status, "available")
  assert.equal(input.persisted.agentRun.status, "completed")
  assert.deepEqual(
    input.persisted.chatTranscript.messages.map((message) => message.role),
    ["user", "assistant"]
  )
  assert.ok(
    input.materialized.resolvedExample.graph.resourceKeys.includes(
      createExampleResourceKey("export_artifact", input.materialized.exportArtifact.id)
    )
  )
  assert.ok(
    input.materialized.resolvedExample.graph.resourceKeys.includes(
      createExampleResourceKey("storage_object", input.materialized.exportStorageObject.id)
    )
  )
  assert.ok(
    input.materialized.resolvedExample.metadata.cleanupHints
      .map((hint) => hint.resourceKey)
      .includes(createExampleResourceKey("organization", input.materialized.organization.id))
  )
  assertCleanupHintsCoverDurableResources({
    cleanupHints: input.materialized.resolvedExample.metadata.cleanupHints,
    resources: input.materialized.resolvedExample.graph.resources,
  })
  assertCleanupHintBefore({
    cleanupHints: input.materialized.resolvedExample.metadata.cleanupHints,
    laterResourceId: input.materialized.exportStorageObject.id,
    laterResourceType: "storage_object",
    earlierResourceId: input.materialized.exportArtifact.id,
    earlierResourceType: "export_artifact",
  })
  assertIncludesAll(input.auditActions, [
    workspaceAuditActions.created,
    documentAuditActions.created,
    documentAuditActions.versionCreated,
    documentAuditActions.parseStarted,
    documentAuditActions.parseCompleted,
    evidenceAuditActions.claimCreated,
    evidenceAuditActions.citationAttached,
    evidenceAuditActions.supportStatusUpdated,
    exportAuditActions.created,
    exportAuditActions.completed,
    agentAuditActions.profileCreated,
    agentAuditActions.runStarted,
    agentAuditActions.toolInvoked,
    agentAuditActions.runStepRecorded,
    agentAuditActions.artifactRecorded,
    agentAuditActions.runCompleted,
    chatAuditActionValues.chatCreated,
    chatAuditActionValues.participantAdded,
    chatAuditActionValues.messagePosted,
    chatAuditActionValues.streamStarted,
    chatAuditActionValues.streamCompleted,
  ])
}

function assertGraphIncludesMaterializedAgentChatRows(
  materialized: MaterializedArtifactWorkflow
): void {
  const expectedRows = [
    ["agent_profile", materialized.agentProfile.id],
    ["agent_run", materialized.agentRun.id],
    ["agent_permission_snapshot", materialized.agentPermissionSnapshot.id],
    ["agent_tool_invocation", materialized.agentToolInvocation.id],
    ["agent_run_step", materialized.agentRunStep.id],
    ["agent_artifact", materialized.agentArtifact.id],
    ["chat", materialized.chat.id],
    ["chat_participant", materialized.chatUserParticipant.id],
    ["chat_participant", materialized.chatAgentParticipant.id],
    ["chat_message", materialized.chatUserMessage.id],
    ["chat_message", materialized.chatAssistantMessage.id],
    ["chat_stream", materialized.chatStream.id],
  ] as const
  const resourceKeys = new Set(materialized.resolvedExample.graph.resourceKeys)
  const cleanupKeys = new Set(
    materialized.resolvedExample.metadata.cleanupHints.map((hint) => hint.resourceKey)
  )

  for (const [resourceType, resourceId] of expectedRows) {
    const resourceKey = createExampleResourceKey(resourceType, resourceId)

    assert.ok(resourceKeys.has(resourceKey), `expected graph resource ${resourceKey}`)
    assert.ok(cleanupKeys.has(resourceKey), `expected cleanup hint for ${resourceKey}`)
  }
}

function assertCleanupHintsCoverDurableResources(input: {
  readonly cleanupHints: readonly {
    readonly resourceId: string
    readonly resourceType: string
  }[]
  readonly resources: readonly {
    readonly lifecycle: "created" | "referenced"
    readonly resourceId: string
    readonly resourceType: string
  }[]
}): void {
  const cleanupKeys = new Set(
    input.cleanupHints.map((hint) => `${hint.resourceType}:${hint.resourceId}`)
  )

  for (const resource of input.resources) {
    if (resource.lifecycle === "referenced") {
      continue
    }

    assert.ok(
      cleanupKeys.has(`${resource.resourceType}:${resource.resourceId}`),
      `expected cleanup hint for ${resource.resourceType}:${resource.resourceId}`
    )
  }
}

function assertCleanupHintBefore(input: {
  readonly cleanupHints: readonly {
    readonly resourceId: string
    readonly resourceType: string
  }[]
  readonly earlierResourceId: string
  readonly earlierResourceType: string
  readonly laterResourceId: string
  readonly laterResourceType: string
}): void {
  const earlierIndex = findCleanupHintIndex(input.cleanupHints, {
    resourceId: input.earlierResourceId,
    resourceType: input.earlierResourceType,
  })
  const laterIndex = findCleanupHintIndex(input.cleanupHints, {
    resourceId: input.laterResourceId,
    resourceType: input.laterResourceType,
  })

  assert.ok(earlierIndex >= 0, `expected cleanup hint for ${input.earlierResourceType}`)
  assert.ok(laterIndex >= 0, `expected cleanup hint for ${input.laterResourceType}`)
  assert.ok(earlierIndex < laterIndex, "expected export artifact cleanup before storage cleanup")
}

function findCleanupHintIndex(
  cleanupHints: readonly {
    readonly resourceId: string
    readonly resourceType: string
  }[],
  target: {
    readonly resourceId: string
    readonly resourceType: string
  }
): number {
  return cleanupHints.findIndex(
    (hint) => hint.resourceType === target.resourceType && hint.resourceId === target.resourceId
  )
}

function assertIncludesAll(
  actualValues: readonly string[],
  expectedValues: readonly string[]
): void {
  for (const expectedValue of expectedValues) {
    assert.ok(actualValues.includes(expectedValue), `Expected audit action ${expectedValue}`)
  }
}
