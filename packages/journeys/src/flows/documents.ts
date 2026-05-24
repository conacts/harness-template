import { Effect } from "effect"

import type { CreateUploadedTextDocumentVersionRequest } from "../api-client.js"
import { JourneyAssertionError, type JourneyError } from "../errors.js"
import type { OrganizationAdminWorkspaceJourney } from "../scenario.js"
import {
  createDocumentStep,
  createUploadedTextDocumentVersionStep,
  listDocumentVersionChunksStep,
  parseUploadedTextDocumentVersionStep,
  type DocumentChunkListJourneyStep,
  type DocumentJourneyStep,
  type ParsedTextDocumentJourneyStep,
  type UploadedTextDocumentVersionJourneyStep,
} from "../steps/index.js"
import { runJourneyStepEffect } from "./effect.js"

export type CreateUploadedTextDocumentFlowInput = {
  readonly contentType?: CreateUploadedTextDocumentVersionRequest["contentType"]
  readonly contentText?: string
  readonly originalFilename?: string
  readonly scenario: OrganizationAdminWorkspaceJourney
}

export type CreateUploadedTextDocumentFlowResult = {
  readonly chunks: DocumentChunkListJourneyStep
  readonly document: DocumentJourneyStep
  readonly parsed: ParsedTextDocumentJourneyStep
  readonly upload: UploadedTextDocumentVersionJourneyStep
}

export type CreateUploadedTextDocumentFlow = (
  input: CreateUploadedTextDocumentFlowInput
) => Effect.Effect<CreateUploadedTextDocumentFlowResult, JourneyError>

const uploadedTextFixture =
  "Access reviews happen quarterly.\n\nIncidents are tracked through closure."

export const createUploadedTextDocumentFlow: CreateUploadedTextDocumentFlow = Effect.fn(
  "journeys.flows.createUploadedTextDocument"
)(function* (input: CreateUploadedTextDocumentFlowInput) {
  const { scenario } = input
  const contentType: NonNullable<CreateUploadedTextDocumentVersionRequest["contentType"]> =
    input.contentType ?? "text/plain"
  const contentText = input.contentText ?? uploadedTextFixture
  const document = yield* runJourneyStepEffect("create uploaded text document", () =>
    createDocumentStep(scenario.api, {
      organizationId: scenario.organizationId,
      title: "Uploaded text journey source",
    })
  )
  const upload = yield* runJourneyStepEffect("upload text document version", () =>
    createUploadedTextDocumentVersionStep(scenario.api, {
      documentId: document.id,
      values: {
        contentText,
        contentType,
        organizationId: scenario.organizationId,
        originalFilename: input.originalFilename ?? getDefaultUploadedTextFilename(contentType),
      },
    })
  )

  scenario.trackStorageObjectId(upload.storageObject.id)
  yield* assertUploadedVersionReferencesStorageEffect(upload)

  const parsed = yield* runJourneyStepEffect("parse uploaded text document version", () =>
    parseUploadedTextDocumentVersionStep(scenario.api, {
      documentVersionId: upload.version.id,
      values: {
        maxChunkCharacters: 120,
        organizationId: scenario.organizationId,
      },
    })
  )
  const chunks = yield* runJourneyStepEffect("list uploaded text document chunks", () =>
    listDocumentVersionChunksStep(scenario.api, {
      documentVersionId: upload.version.id,
      query: {
        limit: 10,
        organizationId: scenario.organizationId,
      },
    })
  )

  return {
    chunks,
    document,
    parsed,
    upload,
  }
})

function assertUploadedVersionReferencesStorageEffect(
  upload: UploadedTextDocumentVersionJourneyStep
): Effect.Effect<void, JourneyAssertionError> {
  if (upload.version.storageObjectId === upload.storageObject.id) {
    return Effect.void
  }

  return Effect.fail(
    new JourneyAssertionError({
      actual: {
        storageObjectId: upload.storageObject.id,
        versionStorageObjectId: upload.version.storageObjectId,
      },
      expectation: "upload document version references uploaded storage object",
      label: "uploaded document version",
    })
  )
}

function getDefaultUploadedTextFilename(contentType: string): string {
  if (contentType === "text/markdown") {
    return "uploaded-text-journey.md"
  }

  if (contentType === "text/csv") {
    return "uploaded-text-journey.csv"
  }

  return "uploaded-text-journey.txt"
}
