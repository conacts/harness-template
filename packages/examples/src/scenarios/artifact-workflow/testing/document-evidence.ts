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
import type { StorageObjectRecord } from "@repo/storage"

import { reserveAndUploadTextEffect } from "./storage.js"
import type { ArtifactWorkflowMaterializationContext } from "./types.js"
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
  "examples.local.materializeArtifactWorkflowDocumentEvidence"
)(function* (context: ArtifactWorkflowMaterializationContext) {
  const sourceStorageObject = yield* reserveAndUploadTextEffect({
    body: sourceText,
    contentType: "text/plain",
    createdByUserId: context.userId,
    originalFilename: "security-policy.txt",
    organizationId: context.organizationId,
    purpose: "document",
    storageService: context.storageService,
  })
  const documentsService = createDocumentsService({
    createChunkId: createSequenceIdFactory(`docchunk_examples_int_${context.runId}`),
    createDocumentId: createSequenceIdFactory(`doc_examples_int_${context.runId}`),
    createParseRunId: createSequenceIdFactory(`docparse_examples_int_${context.runId}`),
    createSourceSpanId: createSequenceIdFactory(`docspan_examples_int_${context.runId}`),
    createVersionId: createSequenceIdFactory(`docver_examples_int_${context.runId}`),
    storage: context.storageService,
  })
  const documentsAuthorization = createDocumentAuthorization(context.organizationId)
  const documentRecord = yield* documentsService.createDocumentEffect({
    actor: context.actor,
    authorization: documentsAuthorization,
    context: context.auditContext,
    createdByUserId: context.userId,
    organizationId: context.organizationId,
    sourceType: "upload",
    title: "Security Policy",
  })
  const documentVersion = yield* documentsService.createUploadDocumentVersionEffect({
    actor: context.actor,
    authorization: documentsAuthorization,
    context: context.auditContext,
    documentId: documentRecord.id,
    organizationId: context.organizationId,
    storageObjectId: sourceStorageObject.id,
  })
  const parseResult = yield* documentsService.parseUploadedTextDocumentVersionEffect({
    actor: context.actor,
    authorization: documentsAuthorization,
    context: context.auditContext,
    documentVersionId: documentVersion.id,
    maxChunkCharacters: 2_000,
    organizationId: context.organizationId,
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
    createCitationId: createSequenceIdFactory(`ecite_examples_int_${context.runId}`),
    createClaimId: createSequenceIdFactory(`eclaim_examples_int_${context.runId}`),
  })
  const claim = yield* evidenceService.createClaimEffect({
    actor: context.actor,
    authorization: createEvidenceAuthorization(context.organizationId),
    claimText: "Customer data is encrypted at rest.",
    context: context.auditContext,
    createdByUserId: context.userId,
    organizationId: context.organizationId,
    sourceResource: {
      id: documentRecord.id,
      type: "document",
    },
    workspaceId: context.workspaceId,
  })
  const evidenceCitation = yield* evidenceService.attachCitationEffect({
    actor: context.actor,
    authorization: createEvidenceAuthorization(context.organizationId),
    context: context.auditContext,
    documentChunkId: documentChunk.id,
    documentId: documentRecord.id,
    documentSourceSpanId: documentSourceSpan.id,
    documentVersionId: documentVersion.id,
    evidenceClaimId: claim.id,
    organizationId: context.organizationId,
    quoteHash: sha256(documentChunk.contentText),
    quoteText: documentChunk.contentText,
    relation: "supports",
  })
  const supportedClaim = yield* evidenceService.updateClaimSupportStatusEffect({
    actor: context.actor,
    authorization: createEvidenceAuthorization(context.organizationId),
    confidenceScore: 94,
    context: context.auditContext,
    evidenceClaimId: claim.id,
    organizationId: context.organizationId,
    supportStatus: "supported",
  })
  const documentChunks = yield* documentsService.listDocumentChunksEffect({
    authorization: documentsAuthorization,
    documentVersionId: documentVersion.id,
    organizationId: context.organizationId,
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
