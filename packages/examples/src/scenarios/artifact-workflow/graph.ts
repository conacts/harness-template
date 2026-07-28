import type { CompletedAgentRunScenario } from "@repo/agents/testing"
import type { PrivateChatTranscriptScenario } from "@repo/chat/testing"
import type { MemberInsert, OrganizationInsert, UserInsert } from "@repo/db/testing"
import type { ParsedTextDocumentScenario } from "@repo/documents/testing"
import type { SupportedEvidenceClaimScenario } from "@repo/evidence/testing"
import type { CompletedMarkdownExportScenario } from "@repo/exports/testing"
import type { WorkspaceRecord } from "@repo/workspaces"

import { createExampleResourceKey } from "../../resolved-examples/index.js"
import type {
  ExampleCleanupHintInput,
  ExampleCleanupOperation,
  ExampleGraphInput,
  ExampleResourceLifecycle,
  ExampleResourceReferenceInput,
} from "../../resolved-examples/index.js"

export type CreateArtifactWorkflowGraphInput = {
  readonly adminMembership: MemberInsert
  readonly agentTrail: CompletedAgentRunScenario | null
  readonly chatTrail: PrivateChatTranscriptScenario | null
  readonly document: ParsedTextDocumentScenario
  readonly evidence: SupportedEvidenceClaimScenario
  readonly exportArtifact: CompletedMarkdownExportScenario
  readonly organization: OrganizationInsert
  readonly user: UserInsert
  readonly workspace: WorkspaceRecord
}

export type CreateArtifactWorkflowCleanupHintsInput = CreateArtifactWorkflowGraphInput

export type CreateMaterializedArtifactWorkflowGraphInput = {
  readonly agentArtifactId: string
  readonly agentPermissionSnapshotId: string
  readonly agentProfileId: string
  readonly agentRunId: string
  readonly agentRunStepId: string
  readonly agentToolInvocationId: string
  readonly chatAgentParticipantId: string
  readonly chatAssistantMessageId: string
  readonly chatId: string
  readonly chatStreamId: string
  readonly chatUserMessageId: string
  readonly chatUserParticipantId: string
  readonly documentChunkId: string
  readonly documentId: string
  readonly documentParseRunId: string
  readonly documentSourceSpanId: string
  readonly documentVersionId: string
  readonly evidenceCitationId: string
  readonly evidenceClaimId: string
  readonly exportArtifactId: string
  readonly exportStorageObjectId: string
  readonly memberId: string
  readonly organizationId: string
  readonly sourceStorageObjectId: string
  readonly userId: string
  readonly workspaceId: string
}

export type CreateMaterializedArtifactWorkflowCleanupHintsInput =
  CreateMaterializedArtifactWorkflowGraphInput

type ArtifactWorkflowResourcePart = {
  readonly cleanup?: ArtifactWorkflowResourceCleanup | null
  readonly label?: string | null
  readonly lifecycle?: ExampleResourceLifecycle
  readonly ownerPackage: string
  readonly resourceId: string
  readonly resourceType: string
}

type ArtifactWorkflowResourceCleanup = {
  readonly operation: ExampleCleanupOperation
  readonly order: number
  readonly reason?: string | null
}

type ArtifactWorkflowGraphParts = {
  readonly organizationId: string
  readonly resources: readonly ArtifactWorkflowResourcePart[]
  readonly workspaceId: string
}

type PackageScenarioResource = {
  readonly label?: string | null
  readonly resourceId: string
  readonly resourceType: string
}

type PackageScenarioCleanupHint = {
  readonly operation: ExampleCleanupOperation
  readonly order: number
  readonly reason?: string | null
  readonly resourceId: string
  readonly resourceType: string
}

export function createArtifactWorkflowGraph(
  input: CreateArtifactWorkflowGraphInput
): ExampleGraphInput {
  return createArtifactWorkflowGraphFromParts(createArtifactWorkflowGraphParts(input))
}

export function createArtifactWorkflowCleanupHints(
  input: CreateArtifactWorkflowCleanupHintsInput
): readonly ExampleCleanupHintInput[] {
  return createArtifactWorkflowCleanupHintsFromParts(createArtifactWorkflowGraphParts(input))
}

export function createMaterializedArtifactWorkflowGraph(
  input: CreateMaterializedArtifactWorkflowGraphInput
): ExampleGraphInput {
  return createArtifactWorkflowGraphFromParts(createMaterializedArtifactWorkflowParts(input))
}

export function createMaterializedArtifactWorkflowCleanupHints(
  input: CreateMaterializedArtifactWorkflowCleanupHintsInput
): readonly ExampleCleanupHintInput[] {
  return createArtifactWorkflowCleanupHintsFromParts(createMaterializedArtifactWorkflowParts(input))
}

function createArtifactWorkflowGraphParts(
  input: CreateArtifactWorkflowGraphInput
): ArtifactWorkflowGraphParts {
  return {
    organizationId: input.organization.id,
    resources: createArtifactWorkflowResourceParts({
      adminMembershipId: input.adminMembership.id,
      agentTrail: input.agentTrail,
      chatTrail: input.chatTrail,
      document: input.document,
      evidence: input.evidence,
      exportArtifact: input.exportArtifact,
      organizationId: input.organization.id,
      organizationLabel: input.organization.name,
      sourceStorageObjectId: input.document.version.storageObjectId,
      sourceStorageObjectLabel: input.document.document.title,
      userId: input.user.id,
      userLabel: input.user.email,
      workspaceId: input.workspace.id,
      workspaceLabel: input.workspace.name,
    }),
    workspaceId: input.workspace.id,
  }
}

function createArtifactWorkflowResourceParts(input: {
  readonly adminMembershipId: string
  readonly agentTrail: CompletedAgentRunScenario | null
  readonly chatTrail: PrivateChatTranscriptScenario | null
  readonly document: ParsedTextDocumentScenario
  readonly evidence: SupportedEvidenceClaimScenario
  readonly exportArtifact: CompletedMarkdownExportScenario
  readonly organizationId: string
  readonly organizationLabel: string
  readonly sourceStorageObjectId: string | null
  readonly sourceStorageObjectLabel: string
  readonly userId: string
  readonly userLabel: string | null
  readonly workspaceId: string
  readonly workspaceLabel: string
}): readonly ArtifactWorkflowResourcePart[] {
  return [
    resourcePart("@repo/auth", "organization", input.organizationId, input.organizationLabel, {
      cleanupOrder: 1_030,
    }),
    resourcePart("@repo/auth", "user", input.userId, input.userLabel, {
      cleanupOrder: 1_020,
    }),
    resourcePart("@repo/auth", "member", input.adminMembershipId, null, {
      cleanupOrder: 1_010,
    }),
    resourcePart("@repo/workspaces", "workspace", input.workspaceId, input.workspaceLabel, {
      cleanupOrder: 1_000,
    }),
    ...optionalResourcePart(
      input.sourceStorageObjectId,
      "@repo/storage",
      "storage_object",
      input.sourceStorageObjectLabel,
      450
    ),
    ...packageResourceParts({
      cleanupHints: input.document.cleanupHints,
      cleanupOffset: 400,
      ownerPackage: "@repo/documents",
      resources: input.document.resources,
    }),
    ...packageResourceParts({
      cleanupHints: input.evidence.cleanupHints,
      cleanupOffset: 300,
      ownerPackage: "@repo/evidence",
      resources: input.evidence.resources,
      resolveLifecycle: (resource) =>
        resource.resourceType === "evidence_citation_source" ? "referenced" : "created",
    }),
    ...packageResourceParts({
      cleanupHints: input.exportArtifact.cleanupHints,
      cleanupOffset: 200,
      ownerPackage: "@repo/exports",
      resources: input.exportArtifact.resources,
      resolveOwnerPackage: (resource) =>
        resource.resourceType === "storage_object" ? "@repo/storage" : "@repo/exports",
    }),
    ...(input.chatTrail
      ? packageResourceParts({
          cleanupHints: input.chatTrail.cleanupHints,
          cleanupOffset: 100,
          ownerPackage: "@repo/chat",
          resources: input.chatTrail.resources,
        })
      : []),
    ...(input.agentTrail
      ? packageResourceParts({
          cleanupHints: input.agentTrail.cleanupHints,
          cleanupOffset: 0,
          ownerPackage: "@repo/agents",
          resources: input.agentTrail.resources,
        })
      : []),
  ]
}

function createMaterializedArtifactWorkflowParts(
  input: CreateMaterializedArtifactWorkflowGraphInput
): ArtifactWorkflowGraphParts {
  return {
    organizationId: input.organizationId,
    resources: [
      resourcePart("@repo/auth", "organization", input.organizationId, "Acme Security Review", {
        cleanupOrder: 1_030,
      }),
      resourcePart("@repo/auth", "user", input.userId, "Acme Admin", {
        cleanupOrder: 1_020,
      }),
      resourcePart("@repo/auth", "member", input.memberId, null, {
        cleanupOrder: 1_010,
      }),
      resourcePart("@repo/workspaces", "workspace", input.workspaceId, "Security Questionnaire", {
        cleanupOrder: 1_000,
      }),
      resourcePart(
        "@repo/storage",
        "storage_object",
        input.sourceStorageObjectId,
        "Security Policy",
        {
          cleanupOrder: 450,
        }
      ),
      resourcePart("@repo/documents", "document", input.documentId, "Security Policy", {
        cleanupOrder: 800,
      }),
      resourcePart("@repo/documents", "document_version", input.documentVersionId, null, {
        cleanupOrder: 700,
      }),
      resourcePart("@repo/documents", "document_parse_run", input.documentParseRunId, null, {
        cleanupOrder: 600,
      }),
      resourcePart("@repo/documents", "document_chunk", input.documentChunkId, null, {
        cleanupOrder: 500,
      }),
      resourcePart("@repo/documents", "document_source_span", input.documentSourceSpanId, null, {
        cleanupOrder: 490,
      }),
      resourcePart("@repo/evidence", "evidence_claim", input.evidenceClaimId, null, {
        cleanupOrder: 320,
      }),
      resourcePart("@repo/evidence", "evidence_citation", input.evidenceCitationId, null, {
        cleanupOrder: 310,
      }),
      resourcePart(
        "@repo/evidence",
        "evidence_citation_source",
        createEvidenceCitationSourceReferenceId({
          documentChunkId: input.documentChunkId,
          documentId: input.documentId,
          documentSourceSpanId: input.documentSourceSpanId,
          documentVersionId: input.documentVersionId,
        }),
        "Security Policy Citation",
        {
          lifecycle: "referenced",
        }
      ),
      resourcePart("@repo/exports", "export_artifact", input.exportArtifactId, "Evidence Packet", {
        cleanupOrder: 210,
      }),
      resourcePart(
        "@repo/storage",
        "storage_object",
        input.exportStorageObjectId,
        "Evidence Packet",
        {
          cleanupOrder: 220,
        }
      ),
      resourcePart("@repo/agents", "agent_artifact", input.agentArtifactId, "Evidence Packet", {
        cleanupOrder: 10,
      }),
      resourcePart("@repo/agents", "agent_run_step", input.agentRunStepId, null, {
        cleanupOrder: 20,
      }),
      resourcePart("@repo/agents", "agent_tool_invocation", input.agentToolInvocationId, null, {
        cleanupOrder: 30,
      }),
      resourcePart(
        "@repo/agents",
        "agent_permission_snapshot",
        input.agentPermissionSnapshotId,
        null,
        {
          cleanupOrder: 50,
        }
      ),
      resourcePart("@repo/agents", "agent_run", input.agentRunId, null, {
        cleanupOrder: 60,
      }),
      resourcePart(
        "@repo/agents",
        "agent_profile",
        input.agentProfileId,
        "Artifact Workflow Agent",
        {
          cleanupOrder: 70,
        }
      ),
      resourcePart("@repo/chat", "chat_stream", input.chatStreamId, null, {
        cleanupOrder: 110,
      }),
      resourcePart(
        "@repo/chat",
        "chat_message",
        input.chatAssistantMessageId,
        "Assistant response",
        {
          cleanupOrder: 120,
        }
      ),
      resourcePart("@repo/chat", "chat_message", input.chatUserMessageId, "User request", {
        cleanupOrder: 130,
      }),
      resourcePart(
        "@repo/chat",
        "chat_participant",
        input.chatAgentParticipantId,
        "Artifact Workflow Agent",
        {
          cleanupOrder: 140,
        }
      ),
      resourcePart("@repo/chat", "chat_participant", input.chatUserParticipantId, "Acme Admin", {
        cleanupOrder: 150,
      }),
      resourcePart("@repo/chat", "chat", input.chatId, "Evidence Packet Request", {
        cleanupOrder: 160,
      }),
    ],
    workspaceId: input.workspaceId,
  }
}

function createArtifactWorkflowGraphFromParts(
  input: ArtifactWorkflowGraphParts
): ExampleGraphInput {
  return {
    agentRunIds: resourceIds(input.resources, "agent_run"),
    chatIds: resourceIds(input.resources, "chat"),
    documentIds: resourceIds(input.resources, "document"),
    evidenceClaimIds: resourceIds(input.resources, "evidence_claim"),
    exportArtifactIds: resourceIds(input.resources, "export_artifact"),
    organizationId: input.organizationId,
    primaryResourceKey: createExampleResourceKey("workspace", input.workspaceId),
    resources: input.resources.map(toResourceInput),
    storageObjectIds: resourceIds(input.resources, "storage_object"),
    userIds: resourceIds(input.resources, "user"),
    workspaceId: input.workspaceId,
  }
}

function createArtifactWorkflowCleanupHintsFromParts(
  input: ArtifactWorkflowGraphParts
): readonly ExampleCleanupHintInput[] {
  return input.resources.flatMap((part) => {
    if (!part.cleanup) {
      return []
    }

    return [
      {
        operation: part.cleanup.operation,
        order: part.cleanup.order,
        reason: part.cleanup.reason ?? null,
        resourceId: part.resourceId,
        resourceType: part.resourceType,
      },
    ]
  })
}

function resourcePart(
  ownerPackage: string,
  resourceType: string,
  resourceId: string,
  label?: string | null,
  options: {
    readonly cleanupOrder?: number
    readonly cleanupOperation?: ExampleCleanupOperation
    readonly lifecycle?: ExampleResourceLifecycle
  } = {}
): ArtifactWorkflowResourcePart {
  return {
    cleanup:
      options.cleanupOrder === undefined
        ? null
        : {
            operation: options.cleanupOperation ?? "delete",
            order: options.cleanupOrder,
          },
    label: label ?? null,
    lifecycle: options.lifecycle ?? "created",
    ownerPackage,
    resourceId,
    resourceType,
  }
}

function optionalResourcePart(
  resourceId: string | null,
  ownerPackage: string,
  resourceType: string,
  label: string,
  cleanupOrder: number
): readonly ArtifactWorkflowResourcePart[] {
  return resourceId !== null && resourceId.length > 0
    ? [resourcePart(ownerPackage, resourceType, resourceId, label, { cleanupOrder })]
    : []
}

function packageResourceParts(input: {
  readonly cleanupHints: readonly PackageScenarioCleanupHint[]
  readonly cleanupOffset: number
  readonly ownerPackage: string
  readonly resources: readonly PackageScenarioResource[]
  readonly resolveLifecycle?: (resource: PackageScenarioResource) => ExampleResourceLifecycle
  readonly resolveOwnerPackage?: (resource: PackageScenarioResource) => string
}): readonly ArtifactWorkflowResourcePart[] {
  return input.resources.map((resource) => {
    const cleanupHint = findCleanupHint(input.cleanupHints, resource)
    const lifecycle = input.resolveLifecycle?.(resource) ?? "created"

    return {
      cleanup:
        lifecycle === "referenced" || !cleanupHint
          ? null
          : {
              operation: cleanupHint.operation,
              order: cleanupHint.order + input.cleanupOffset,
              reason: cleanupHint.reason ?? null,
            },
      label: resource.label ?? null,
      lifecycle,
      ownerPackage: input.resolveOwnerPackage?.(resource) ?? input.ownerPackage,
      resourceId: resource.resourceId,
      resourceType: resource.resourceType,
    }
  })
}

function findCleanupHint(
  cleanupHints: readonly PackageScenarioCleanupHint[],
  resource: PackageScenarioResource
): PackageScenarioCleanupHint | null {
  return (
    cleanupHints.find(
      (hint) =>
        hint.resourceType === resource.resourceType && hint.resourceId === resource.resourceId
    ) ?? null
  )
}

function toResourceInput(part: ArtifactWorkflowResourcePart): ExampleResourceReferenceInput {
  return {
    label: part.label ?? null,
    lifecycle: part.lifecycle ?? "created",
    ownerPackage: part.ownerPackage,
    resourceId: part.resourceId,
    resourceType: part.resourceType,
  }
}

function resourceIds(
  resources: readonly ArtifactWorkflowResourcePart[],
  resourceType: string
): readonly string[] {
  return resources
    .filter((resource) => resource.resourceType === resourceType)
    .map((resource) => resource.resourceId)
}

function createEvidenceCitationSourceReferenceId(input: {
  readonly documentChunkId: string
  readonly documentId: string
  readonly documentSourceSpanId: string | null
  readonly documentVersionId: string
}): string {
  return [
    input.documentId,
    input.documentVersionId,
    input.documentChunkId,
    input.documentSourceSpanId ?? "none",
  ].join(":")
}
