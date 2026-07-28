import { Effect } from "effect"

import type { ChatAccessAuthorizationInput } from "../access.js"
import { ChatRepositoryError, type ChatServiceError } from "../errors.js"

export const ownerValidatedChatResourceTypes = [
  "document",
  "document_chunk",
  "document_source_span",
  "evidence_citation",
  "evidence_claim",
  "storage_object",
] as const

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

/**
 * Creates the provider-neutral default for Chat's linked-resource port.
 *
 * Unknown application resource types retain the existing extension behavior.
 * Owner-known durable resources fail closed until an application explicitly
 * composes the matching owner readers through `@repo/chat/owner-validation`.
 */
export function createChatLinkedResourceValidator(): ChatLinkedResourceValidator {
  return {
    validateAttachmentEffect: (input) =>
      requiresAttachmentOwnerValidation(input) ? missingOwnerValidatorEffect(input) : Effect.void,
    validateCitationEffect: (input) =>
      requiresCitationOwnerValidation(input) ? missingOwnerValidatorEffect(input) : Effect.void,
  }
}

function requiresAttachmentOwnerValidation(input: ChatLinkedResourceValidationInput): boolean {
  return isOwnerValidatedResourceType(input.resourceType) || hasNonEmptyValue(input.storageObjectId)
}

function requiresCitationOwnerValidation(input: ChatLinkedResourceValidationInput): boolean {
  return (
    isOwnerValidatedResourceType(input.resourceType) ||
    hasNonEmptyValue(input.documentId) ||
    hasNonEmptyValue(input.documentChunkId) ||
    hasNonEmptyValue(input.documentSourceSpanId) ||
    hasNonEmptyValue(input.storageObjectId)
  )
}

function isOwnerValidatedResourceType(value: string): boolean {
  return ownerValidatedChatResourceTypes.some((resourceType) => resourceType === value)
}

function hasNonEmptyValue(value: string | null | undefined): boolean {
  return value !== null && value !== undefined && value.length > 0
}

function missingOwnerValidatorEffect(
  input: ChatLinkedResourceValidationInput
): Effect.Effect<never, ChatRepositoryError> {
  return Effect.fail(
    new ChatRepositoryError({
      cause: new Error(
        `No owner validator is configured for Chat resource type ${input.resourceType}.`
      ),
      operation: "resolveLinkedResourceOwnerValidator",
    })
  )
}
