import {
  createDocumentsService,
  type DocumentsService,
  type DocumentsServiceError,
} from "@repo/documents"
import {
  createEvidenceService,
  type EvidenceService,
  type EvidenceServiceError,
} from "@repo/evidence"
import { createStorageService, type StorageError, type StorageService } from "@repo/storage"
import { Effect } from "effect"

import {
  ChatInputError,
  ChatLinkedResourceNotFoundError,
  ChatLinkedResourceValidationError,
} from "../errors.js"
import type { ChatAccessAuthorizationInput } from "../access.js"
import type { ChatServiceError } from "../errors.js"

export type ChatLinkedResourceValidationInput = {
  readonly authorization: ChatAccessAuthorizationInput
  readonly documentChunkId?: string | null
  readonly documentId?: string | null
  readonly documentSourceSpanId?: string | null
  readonly organizationId: string
  readonly resourceId: string
  readonly resourceType: string
  readonly storageObjectId?: string | null
  readonly workspaceId: string | null
}

export type ChatLinkedResourceValidator = {
  readonly validateAttachmentEffect: (
    input: ChatLinkedResourceValidationInput
  ) => Effect.Effect<void, ChatServiceError>
  readonly validateCitationEffect: (
    input: ChatLinkedResourceValidationInput
  ) => Effect.Effect<void, ChatServiceError>
}

export type CreateOwnerPackageChatLinkedResourceValidatorOptions = {
  readonly documents?: DocumentsService
  readonly evidence?: EvidenceService
  readonly storage?: StorageService
}

export function createOwnerPackageChatLinkedResourceValidator(
  options: CreateOwnerPackageChatLinkedResourceValidatorOptions = {}
): ChatLinkedResourceValidator {
  const documents = options.documents ?? createDocumentsService()
  const evidence = options.evidence ?? createEvidenceService()
  const storage = options.storage ?? createStorageService()

  const validateAttachmentEffect = Effect.fn("chat.linkedResources.validateAttachment")(function* (
    input: ChatLinkedResourceValidationInput
  ) {
    yield* validatePrimaryLinkedResourceEffect({ documents, evidence, input, storage })

    if (
      input.storageObjectId !== null &&
      input.storageObjectId !== undefined &&
      input.storageObjectId.length > 0 &&
      input.resourceType !== "storage_object"
    ) {
      yield* validateStorageObjectEffect(storage, {
        organizationId: input.organizationId,
        resourceId: input.storageObjectId,
        resourceType: "storage_object",
      })
    }
  })

  const validateCitationEffect = Effect.fn("chat.linkedResources.validateCitation")(function* (
    input: ChatLinkedResourceValidationInput
  ) {
    yield* validatePrimaryLinkedResourceEffect({ documents, evidence, input, storage })

    const documentId =
      input.documentId ?? (input.resourceType === "document" ? input.resourceId : null)

    if (
      (documentId === null || documentId.length === 0) &&
      ((input.documentChunkId !== null &&
        input.documentChunkId !== undefined &&
        input.documentChunkId.length > 0) ||
        (input.documentSourceSpanId !== null &&
          input.documentSourceSpanId !== undefined &&
          input.documentSourceSpanId.length > 0))
    ) {
      return yield* Effect.fail(
        new ChatInputError({
          field: "documentId",
          message:
            "documentId is required when a chat citation references a document chunk or source span.",
        })
      )
    }

    if (documentId !== null && documentId.length > 0) {
      if (input.resourceType === "document" && input.resourceId !== documentId) {
        return yield* Effect.fail(
          new ChatInputError({
            field: "documentId",
            message: "documentId must match resourceId for document chat citations.",
          })
        )
      }

      yield* validateDocumentCitationSourceEffect(documents, {
        documentChunkId: input.documentChunkId,
        documentId,
        documentSourceSpanId: input.documentSourceSpanId,
        organizationId: input.organizationId,
        resourceId: documentId,
        resourceType: "document",
      })
    }
  })

  return {
    validateAttachmentEffect,
    validateCitationEffect,
  }
}

function validatePrimaryLinkedResourceEffect(input: {
  readonly documents: DocumentsService
  readonly evidence: EvidenceService
  readonly input: ChatLinkedResourceValidationInput
  readonly storage: StorageService
}): Effect.Effect<void, ChatServiceError> {
  switch (input.input.resourceType) {
    case "document":
      return validateDocumentEffect(input.documents, input.input)
    case "document_chunk":
      return validateDocumentChunkEffect(input.documents, input.input)
    case "document_source_span":
      return validateDocumentSourceSpanEffect(input.documents, input.input)
    case "evidence_citation":
      return validateEvidenceCitationEffect(input.evidence, input.input)
    case "evidence_claim":
      return validateEvidenceClaimEffect(input.evidence, input.input)
    case "storage_object":
      return validateStorageObjectEffect(input.storage, input.input)
    default:
      return Effect.void
  }
}

function validateDocumentChunkEffect(
  documents: DocumentsService,
  input: Pick<ChatLinkedResourceValidationInput, "organizationId" | "resourceId" | "resourceType">
): Effect.Effect<void, ChatServiceError> {
  return documents
    .getDocumentChunkEffect({
      documentChunkId: input.resourceId,
      organizationId: input.organizationId,
    })
    .pipe(
      Effect.asVoid,
      Effect.mapError((error) => mapLinkedResourceError(error, input))
    )
}

function validateDocumentSourceSpanEffect(
  documents: DocumentsService,
  input: Pick<ChatLinkedResourceValidationInput, "organizationId" | "resourceId" | "resourceType">
): Effect.Effect<void, ChatServiceError> {
  return documents
    .getDocumentSourceSpanEffect({
      documentSourceSpanId: input.resourceId,
      organizationId: input.organizationId,
    })
    .pipe(
      Effect.asVoid,
      Effect.mapError((error) => mapLinkedResourceError(error, input))
    )
}

function validateDocumentEffect(
  documents: DocumentsService,
  input: Pick<ChatLinkedResourceValidationInput, "organizationId" | "resourceId" | "resourceType">
): Effect.Effect<void, ChatServiceError> {
  return documents
    .getDocumentEffect({
      documentId: input.resourceId,
      organizationId: input.organizationId,
    })
    .pipe(
      Effect.asVoid,
      Effect.mapError((error) => mapLinkedResourceError(error, input))
    )
}

function validateDocumentCitationSourceEffect(
  documents: DocumentsService,
  input: {
    readonly documentChunkId?: string | null
    readonly documentId: string
    readonly documentSourceSpanId?: string | null
    readonly organizationId: string
    readonly resourceId: string
    readonly resourceType: string
  }
): Effect.Effect<void, ChatServiceError> {
  return documents
    .validateDocumentCitationSourceEffect({
      documentChunkId: input.documentChunkId,
      documentId: input.documentId,
      documentSourceSpanId: input.documentSourceSpanId,
      organizationId: input.organizationId,
    })
    .pipe(
      Effect.asVoid,
      Effect.mapError((error) => mapLinkedResourceError(error, input))
    )
}

function validateEvidenceClaimEffect(
  evidence: EvidenceService,
  input: ChatLinkedResourceValidationInput
): Effect.Effect<void, ChatServiceError> {
  return evidence
    .getClaimBundleEffect({
      authorization: input.authorization,
      evidenceClaimId: input.resourceId,
      expectedWorkspaceId: input.workspaceId,
      organizationId: input.organizationId,
    })
    .pipe(
      Effect.asVoid,
      Effect.mapError((error) => mapLinkedResourceError(error, input))
    )
}

function validateEvidenceCitationEffect(
  evidence: EvidenceService,
  input: ChatLinkedResourceValidationInput
): Effect.Effect<void, ChatServiceError> {
  return evidence
    .getCitationEffect({
      authorization: input.authorization,
      evidenceCitationId: input.resourceId,
      expectedWorkspaceId: input.workspaceId,
      organizationId: input.organizationId,
    })
    .pipe(
      Effect.asVoid,
      Effect.mapError((error) => mapLinkedResourceError(error, input))
    )
}

function validateStorageObjectEffect(
  storage: StorageService,
  input: Pick<ChatLinkedResourceValidationInput, "organizationId" | "resourceId" | "resourceType">
): Effect.Effect<void, ChatServiceError> {
  return storage
    .getStorageObjectEffect({
      owner: {
        organizationId: input.organizationId,
        type: "organization",
      },
      storageObjectId: input.resourceId,
    })
    .pipe(
      Effect.asVoid,
      Effect.mapError((error) => mapLinkedResourceError(error, input))
    )
}

function mapLinkedResourceError(
  error: DocumentsServiceError | EvidenceServiceError | StorageError,
  input: Pick<ChatLinkedResourceValidationInput, "resourceId" | "resourceType">
): ChatServiceError {
  if (isNotFoundError(error)) {
    return new ChatLinkedResourceNotFoundError({
      resourceId: input.resourceId,
      resourceType: input.resourceType,
    })
  }

  if (isAccessError(error)) {
    return error
  }

  return new ChatLinkedResourceValidationError({
    cause: error,
    operation: error._tag,
    resourceId: input.resourceId,
    resourceType: input.resourceType,
  })
}

function isNotFoundError(error: { readonly _tag: string }): boolean {
  return (
    error._tag === "DocumentsNotFoundError" ||
    error._tag === "EvidenceNotFoundError" ||
    error._tag === "StorageObjectNotFoundError"
  )
}

function isAccessError(error: { readonly _tag: string }): error is ChatServiceError {
  return (
    error._tag === "AccessDeniedError" ||
    error._tag === "AccessInputError" ||
    error._tag === "AccessReaderError"
  )
}
