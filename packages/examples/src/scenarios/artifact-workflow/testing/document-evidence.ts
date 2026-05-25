import { Effect } from "effect"

import {
  createDocumentsService,
  type DocumentsAccessAuthorizationInput,
  type DocumentChunkRecord,
  type DocumentParseRunRecord,
  type DocumentRecord,
  type DocumentSourceSpanRecord,
  type DocumentVersionRecord,
} from "@repo/documents"
import {
  createEvidenceService,
  type EvidenceAccessAuthorizationInput,
  type EvidenceCitationRecord,
  type EvidenceClaimRecord,
} from "@repo/evidence"
import type { StorageObjectRecord, StorageService } from "@repo/storage"

import { reserveAndUploadTextEffect } from "./storage.js"
import type { ArtifactWorkflowActor, ArtifactWorkflowAuditContext } from "./types.js"
import { createSequenceIdFactory, requireFirstEffect, sha256 } from "./utilities.js"

const sourceText =
  "Customer data is encrypted at rest.\n\nAll production systems require quarterly access review."

export type MaterializedArtifactWorkflowDocumentEvidence = {
  readonly documentChunk: DocumentChunkRecord
  readonly documentChunks: readonly DocumentChunkRecord[]
  readonly documentRecord: DocumentRecord
  readonly documentSourceSpan: DocumentSourceSpanRecord
  readonly documentVersion: DocumentVersionRecord
  readonly evidenceCitation: EvidenceCitationRecord
  readonly parseRun: DocumentParseRunRecord
  readonly sourceStorageObject: StorageObjectRecord
  readonly supportedClaim: EvidenceClaimRecord
}

export const materializeArtifactWorkflowDocumentEvidenceEffect = Effect.fn(
  "examples.testing.materializeArtifactWorkflowDocumentEvidence"
)(function* (input: {
  readonly actor: ArtifactWorkflowActor
  readonly auditContext: ArtifactWorkflowAuditContext
  readonly organizationId: string
  readonly runId: string
  readonly storageService: StorageService
  readonly userId: string
  readonly workspaceId: string
}) {
  const sourceStorageObject = yield* reserveAndUploadTextEffect({
    body: sourceText,
    contentType: "text/plain",
    createdByUserId: input.userId,
    originalFilename: "security-policy.txt",
    organizationId: input.organizationId,
    purpose: "document",
    storageService: input.storageService,
  })
  const documentsService = createDocumentsService({
    createChunkId: createSequenceIdFactory(`docchunk_examples_int_${input.runId}`),
    createDocumentId: createSequenceIdFactory(`doc_examples_int_${input.runId}`),
    createParseRunId: createSequenceIdFactory(`docparse_examples_int_${input.runId}`),
    createSourceSpanId: createSequenceIdFactory(`docspan_examples_int_${input.runId}`),
    createVersionId: createSequenceIdFactory(`docver_examples_int_${input.runId}`),
    storage: input.storageService,
  })
  const documentsAuthorization = createDocumentAuthorization(input.organizationId)
  const documentRecord = yield* documentsService.createDocumentEffect({
    actor: input.actor,
    authorization: documentsAuthorization,
    context: input.auditContext,
    createdByUserId: input.userId,
    organizationId: input.organizationId,
    sourceType: "upload",
    title: "Security Policy",
  })
  const documentVersion = yield* documentsService.createUploadDocumentVersionEffect({
    actor: input.actor,
    authorization: documentsAuthorization,
    context: input.auditContext,
    documentId: documentRecord.id,
    organizationId: input.organizationId,
    storageObjectId: sourceStorageObject.id,
  })
  const parseResult = yield* documentsService.parseUploadedTextDocumentVersionEffect({
    actor: input.actor,
    authorization: documentsAuthorization,
    context: input.auditContext,
    documentVersionId: documentVersion.id,
    maxChunkCharacters: 2_000,
    organizationId: input.organizationId,
  })
  const documentChunk = yield* requireFirstEffect(
    parseResult.chunks,
    "Expected uploaded text parsing to create a document chunk."
  )
  const documentSourceSpan = yield* requireFirstEffect(
    parseResult.sourceSpans,
    "Expected uploaded text parsing to create a source span."
  )
  const evidenceService = createEvidenceService({
    createCitationId: createSequenceIdFactory(`ecite_examples_int_${input.runId}`),
    createClaimId: createSequenceIdFactory(`eclaim_examples_int_${input.runId}`),
  })
  const claim = yield* evidenceService.createClaimEffect({
    actor: input.actor,
    authorization: createEvidenceAuthorization(input.organizationId),
    claimText: "Customer data is encrypted at rest.",
    context: input.auditContext,
    createdByUserId: input.userId,
    organizationId: input.organizationId,
    sourceResource: {
      id: documentRecord.id,
      type: "document",
    },
    workspaceId: input.workspaceId,
  })
  const evidenceCitation = yield* evidenceService.attachCitationEffect({
    actor: input.actor,
    authorization: createEvidenceAuthorization(input.organizationId),
    context: input.auditContext,
    documentChunkId: documentChunk.id,
    documentId: documentRecord.id,
    documentSourceSpanId: documentSourceSpan.id,
    documentVersionId: documentVersion.id,
    evidenceClaimId: claim.id,
    organizationId: input.organizationId,
    quoteHash: sha256(documentChunk.contentText),
    quoteText: documentChunk.contentText,
    relation: "supports",
  })
  const supportedClaim = yield* evidenceService.updateClaimSupportStatusEffect({
    actor: input.actor,
    authorization: createEvidenceAuthorization(input.organizationId),
    confidenceScore: 94,
    context: input.auditContext,
    evidenceClaimId: claim.id,
    organizationId: input.organizationId,
    supportStatus: "supported",
  })
  const documentChunks = yield* documentsService.listDocumentChunksEffect({
    authorization: documentsAuthorization,
    documentVersionId: documentVersion.id,
    organizationId: input.organizationId,
  })

  return {
    documentChunk,
    documentChunks,
    documentRecord,
    documentSourceSpan,
    documentVersion,
    evidenceCitation,
    parseRun: parseResult.parseRun,
    sourceStorageObject,
    supportedClaim,
  } satisfies MaterializedArtifactWorkflowDocumentEvidence
})

function createDocumentAuthorization(organizationId: string): DocumentsAccessAuthorizationInput {
  return {
    actor: {
      apiKeyId: `artifact_workflow_documents_${organizationId}`,
      configId: "org_test",
      environment: "test",
      organizationId,
      type: "api_key",
    },
    permissionGrants: [
      { permissions: ["create"], resource: "document" },
      { permissions: ["read"], resource: "document_chunk" },
      { permissions: ["create", "parse"], resource: "document_version" },
    ],
  }
}

function createEvidenceAuthorization(organizationId: string): EvidenceAccessAuthorizationInput {
  return {
    actor: {
      apiKeyId: `artifact_workflow_${organizationId}`,
      configId: "org_test",
      environment: "test",
      organizationId,
      type: "api_key",
    },
    permissionGrants: [
      { permissions: ["create", "read", "update"], resource: "evidence_claim" },
      { permissions: ["create", "read"], resource: "evidence_citation" },
    ],
  }
}
