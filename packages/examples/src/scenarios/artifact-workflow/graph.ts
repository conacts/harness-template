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

export type CreateArtifactWorkflowCleanupHintsInput = {
  readonly adminMembership: MemberInsert
  readonly agentTrail: CompletedAgentRunScenario | null
  readonly chatTrail: PrivateChatTranscriptScenario | null
  readonly document: ParsedTextDocumentScenario
  readonly evidence: SupportedEvidenceClaimScenario
  readonly exportArtifact: CompletedMarkdownExportScenario
  readonly organizationId: string
  readonly userId: string
  readonly workspaceId: string
}

export type CreateMaterializedArtifactWorkflowGraphInput = {
  readonly agentRunId: string
  readonly chatId: string
  readonly documentChunkId: string
  readonly documentId: string
  readonly documentParseRunId: string
  readonly documentSourceSpanId: string
  readonly documentVersionId: string
  readonly evidenceClaimId: string
  readonly exportArtifactId: string
  readonly exportStorageObjectId: string
  readonly memberId: string
  readonly organizationId: string
  readonly sourceStorageObjectId: string
  readonly userId: string
  readonly workspaceId: string
}

export type CreateMaterializedArtifactWorkflowCleanupHintsInput = {
  readonly agentRunId: string
  readonly chatId: string
  readonly documentId: string
  readonly evidenceClaimId: string
  readonly exportArtifactId: string
  readonly exportStorageObjectId: string
  readonly memberId: string
  readonly organizationId: string
  readonly sourceStorageObjectId: string
  readonly userId: string
  readonly workspaceId: string
}

export function createArtifactWorkflowGraph(
  input: CreateArtifactWorkflowGraphInput
): ExampleGraphInput {
  return {
    agentRunIds: input.agentTrail ? [input.agentTrail.completedRun.id] : [],
    chatIds: input.chatTrail ? [input.chatTrail.chat.id] : [],
    documentIds: [input.document.document.id],
    evidenceClaimIds: [input.evidence.claim.id],
    exportArtifactIds: [input.exportArtifact.exportArtifact.id],
    organizationId: input.organization.id,
    primaryResourceKey: createExampleResourceKey("workspace", input.workspace.id),
    resources: createArtifactWorkflowResources(input),
    storageObjectIds: [
      input.document.version.storageObjectId,
      input.exportArtifact.storageObject.id,
    ].filter((storageObjectId): storageObjectId is string => Boolean(storageObjectId)),
    userIds: [input.user.id],
    workspaceId: input.workspace.id,
  }
}

export function createArtifactWorkflowCleanupHints(
  input: CreateArtifactWorkflowCleanupHintsInput
): readonly ExampleCleanupHintInput[] {
  return [
    ...(input.agentTrail ? offsetCleanupHints(input.agentTrail.cleanupHints, 0) : []),
    ...(input.chatTrail ? offsetCleanupHints(input.chatTrail.cleanupHints, 100) : []),
    ...offsetCleanupHints(input.exportArtifact.cleanupHints, 200),
    ...offsetCleanupHints(input.evidence.cleanupHints, 300),
    ...offsetCleanupHints(input.document.cleanupHints, 400),
    cleanupHint(1_000, "delete", "workspace", input.workspaceId),
    cleanupHint(1_010, "delete", "member", input.adminMembership.id),
    cleanupHint(1_020, "delete", "user", input.userId),
    cleanupHint(1_030, "delete", "organization", input.organizationId),
  ]
}

export function createMaterializedArtifactWorkflowGraph(
  input: CreateMaterializedArtifactWorkflowGraphInput
): ExampleGraphInput {
  return {
    agentRunIds: [input.agentRunId],
    chatIds: [input.chatId],
    documentIds: [input.documentId],
    evidenceClaimIds: [input.evidenceClaimId],
    exportArtifactIds: [input.exportArtifactId],
    organizationId: input.organizationId,
    primaryResourceKey: createExampleResourceKey("workspace", input.workspaceId),
    resources: [
      resource("@repo/auth", "organization", input.organizationId, "Acme Security Review"),
      resource("@repo/auth", "user", input.userId, "Acme Admin"),
      resource("@repo/auth", "member", input.memberId),
      resource("@repo/workspaces", "workspace", input.workspaceId, "Security Questionnaire"),
      resource("@repo/storage", "storage_object", input.sourceStorageObjectId, "Security Policy"),
      resource("@repo/documents", "document", input.documentId, "Security Policy"),
      resource("@repo/documents", "document_version", input.documentVersionId),
      resource("@repo/documents", "document_parse_run", input.documentParseRunId),
      resource("@repo/documents", "document_chunk", input.documentChunkId),
      resource("@repo/documents", "document_source_span", input.documentSourceSpanId),
      resource("@repo/evidence", "evidence_claim", input.evidenceClaimId),
      resource(
        "@repo/evidence",
        "evidence_citation_source",
        input.documentSourceSpanId,
        "Security Policy Citation",
        "referenced"
      ),
      resource("@repo/exports", "export_artifact", input.exportArtifactId, "Evidence Packet"),
      resource("@repo/storage", "storage_object", input.exportStorageObjectId, "Evidence Packet"),
      resource("@repo/agents", "agent_run", input.agentRunId),
      resource("@repo/chat", "chat", input.chatId, "Evidence Packet Request"),
    ],
    storageObjectIds: [input.sourceStorageObjectId, input.exportStorageObjectId],
    userIds: [input.userId],
    workspaceId: input.workspaceId,
  }
}

export function createMaterializedArtifactWorkflowCleanupHints(
  input: CreateMaterializedArtifactWorkflowCleanupHintsInput
): readonly ExampleCleanupHintInput[] {
  return [
    cleanupHint(10, "delete", "chat", input.chatId),
    cleanupHint(20, "delete", "agent_run", input.agentRunId),
    cleanupHint(30, "delete", "export_artifact", input.exportArtifactId),
    cleanupHint(40, "delete", "evidence_claim", input.evidenceClaimId),
    cleanupHint(50, "delete", "document", input.documentId),
    cleanupHint(60, "delete", "storage_object", input.exportStorageObjectId),
    cleanupHint(70, "delete", "storage_object", input.sourceStorageObjectId),
    cleanupHint(80, "delete", "workspace", input.workspaceId),
    cleanupHint(90, "delete", "member", input.memberId),
    cleanupHint(100, "delete", "user", input.userId),
    cleanupHint(110, "delete", "organization", input.organizationId),
  ]
}

function createArtifactWorkflowResources(
  input: CreateArtifactWorkflowGraphInput
): readonly ExampleResourceReferenceInput[] {
  return [
    resource("@repo/auth", "organization", input.organization.id, input.organization.name),
    resource("@repo/auth", "user", input.user.id, input.user.email),
    resource("@repo/auth", "member", input.adminMembership.id),
    resource("@repo/workspaces", "workspace", input.workspace.id, input.workspace.name),
    ...packageResources("@repo/documents", input.document.resources),
    ...packageResources("@repo/evidence", input.evidence.resources, (resource) =>
      resource.resourceType === "evidence_citation_source" ? "referenced" : "created"
    ),
    ...packageResources("@repo/exports", input.exportArtifact.resources),
    ...(input.chatTrail ? packageResources("@repo/chat", input.chatTrail.resources) : []),
    ...(input.agentTrail ? packageResources("@repo/agents", input.agentTrail.resources) : []),
  ]
}

function resource(
  ownerPackage: string,
  resourceType: string,
  resourceId: string,
  label?: string | null,
  lifecycle: ExampleResourceReferenceInput["lifecycle"] = "created"
): ExampleResourceReferenceInput {
  return {
    label: label ?? null,
    lifecycle,
    ownerPackage,
    resourceId,
    resourceType,
  }
}

function cleanupHint(
  order: number,
  operation: ExampleCleanupHintInput["operation"],
  resourceType: string,
  resourceId: string
): ExampleCleanupHintInput {
  return {
    operation,
    order,
    resourceId,
    resourceType,
  }
}

function offsetCleanupHints(
  cleanupHints: readonly ExampleCleanupHintInput[],
  offset: number
): readonly ExampleCleanupHintInput[] {
  return cleanupHints.map((hint) => ({
    ...hint,
    order: hint.order + offset,
  }))
}

function packageResources(
  ownerPackage: string,
  resources: readonly {
    readonly label?: string | null
    readonly resourceId: string
    readonly resourceType: string
  }[],
  resolveLifecycle: (resource: {
    readonly label?: string | null
    readonly resourceId: string
    readonly resourceType: string
  }) => ExampleResourceLifecycle = () => "created"
): readonly ExampleResourceReferenceInput[] {
  return resources.map((packageResource) => ({
    label: packageResource.label ?? null,
    lifecycle: resolveLifecycle(packageResource),
    ownerPackage,
    resourceId: packageResource.resourceId,
    resourceType: packageResource.resourceType,
  }))
}
