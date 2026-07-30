import { createHash } from "node:crypto"

import type { DocumentsAccessAuthorizationInput } from "@repo/documents"
import type { StorageObjectOwner, StorageService } from "@repo/storage/core"
import { Effect } from "effect"

import { ConnectorsInputError, ConnectorsMaterializationError } from "../errors.js"
import { requireConnectorActionAccessEffect } from "./access.js"
import type { ConnectorsServiceDependencies } from "./dependencies.js"
import type {
  ConnectorsService,
  ConnectorsServiceEffect,
  FetchConnectorArtifactInput,
  FetchConnectorArtifactResult,
  MaterializeConnectorArtifactInput,
  MaterializeConnectorArtifactResult,
} from "./types.js"
import { normalizeRematerializationPolicyEffect } from "./validation.js"

type ConnectorMaterializationOperations = {
  readonly fetchArtifactAfterAccessEffect: (
    input: FetchConnectorArtifactInput
  ) => ConnectorsServiceEffect<FetchConnectorArtifactResult>
}

type ArtifactBody = {
  readonly body: string | Uint8Array
  readonly byteSize: number
  readonly checksumSha256: string
}

export function createConnectorMaterializationOperations(
  dependencies: ConnectorsServiceDependencies,
  operations: ConnectorMaterializationOperations
): Pick<ConnectorsService, "materializeArtifactEffect"> {
  const materializeArtifactEffect = Effect.fn("connectors.service.materializeArtifact")(function* (
    input: MaterializeConnectorArtifactInput
  ) {
    yield* normalizeRematerializationPolicyEffect(input.rematerializationPolicy)
    yield* requireConnectorActionAccessEffect({
      actionId: "connectors.artifact.materialize",
      authorization: input.authorization,
      organizationId: input.organizationId,
      resourceType: "connector_external_artifact",
    })
    const documents = yield* dependencies.resolveDocumentsServiceEffect()
    yield* documents
      .getDocumentEffect({
        documentId: input.documentId,
        organizationId: input.organizationId,
      })
      .pipe(Effect.mapError((cause) => createMaterializationError(cause, "validateDocumentTarget")))
    const fetched = yield* operations.fetchArtifactAfterAccessEffect({
      actor: input.actor,
      authorization: input.authorization,
      context: input.context,
      externalResourceId: input.externalResourceId,
      kind: input.kind,
      organizationId: input.organizationId,
      syncJobId: input.syncJobId,
    })
    const artifactBody = yield* createArtifactBodyEffect(fetched)
    if (artifactBody.byteSize > dependencies.maxArtifactBytes) {
      return yield* Effect.fail(
        new ConnectorsInputError({
          field: "externalResourceId",
          message: `Connector artifact body is ${artifactBody.byteSize} bytes, exceeding the ${dependencies.maxArtifactBytes} byte limit.`,
        })
      )
    }

    const storage = yield* dependencies.resolveStorageServiceEffect()
    const owner = {
      organizationId: fetched.artifact.organizationId,
      type: "organization",
    } as const
    const reserved = yield* storage
      .reserveStorageObjectEffect({
        byteSize: artifactBody.byteSize,
        checksumSha256: artifactBody.checksumSha256,
        contentType: fetched.artifact.contentType,
        createdByUserId: input.actor?.type === "user" ? (input.actor.id ?? null) : null,
        originalFilename: fetched.artifact.originalFilename,
        owner,
        purpose: "document",
        visibility: "organization",
      })
      .pipe(Effect.mapError((cause) => createMaterializationError(cause, "reserveStorageObject")))
    const uploaded = yield* storage
      .uploadReservedStorageObjectEffect({
        body: artifactBody.body,
        checksumSha256: artifactBody.checksumSha256,
        owner,
        storageObjectId: reserved.id,
      })
      .pipe(
        Effect.mapError((cause) =>
          createMaterializationError(cause, "uploadStorageObject", reserved.id)
        )
      )
    const documentVersion = yield* documents
      .createStorageBackedDocumentVersionEffect({
        actionId: "documents.version.create",
        actor: input.actor,
        authorization: createDocumentVersionAuthorization(input),
        context: input.context,
        documentId: input.documentId,
        organizationId: fetched.artifact.organizationId,
        sourceType: "connector",
        storageObjectId: uploaded.storageObject.id,
      })
      .pipe(
        Effect.mapError((cause) => createMaterializationError(cause, "createDocumentVersion")),
        Effect.catch((error) =>
          deleteUploadedStorageObjectAfterDocumentFailureEffect(storage, {
            error,
            owner,
            storageObjectId: uploaded.storageObject.id,
          })
        )
      )

    return {
      artifact: fetched.artifact,
      documentVersion,
      storageObject: uploaded.storageObject,
    } satisfies MaterializeConnectorArtifactResult
  })

  return {
    materializeArtifactEffect,
  }
}

function createDocumentVersionAuthorization(
  input: MaterializeConnectorArtifactInput
): DocumentsAccessAuthorizationInput {
  if (input.authorization.actor.type !== "agent") {
    return input.documentAuthorization ?? input.authorization
  }

  return {
    actor: input.authorization.actor,
    allowedActionIds: ["documents.version.create"],
    permissionGrants: input.authorization.permissionGrants,
  }
}

const createArtifactBodyEffect = Effect.fn("connectors.service.createArtifactBody")(function* (
  fetched: FetchConnectorArtifactResult
) {
  if (fetched.artifact.status !== "available") {
    return yield* Effect.fail(
      new ConnectorsInputError({
        field: "externalResourceId",
        message: "Only available connector artifacts can be materialized.",
      })
    )
  }

  if (fetched.contentText !== null && fetched.contentText !== undefined) {
    const bytes = new TextEncoder().encode(fetched.contentText)

    return {
      body: fetched.contentText,
      byteSize: bytes.byteLength,
      checksumSha256: createSha256(bytes),
    } satisfies ArtifactBody
  }

  if (fetched.contentBase64 !== null && fetched.contentBase64 !== undefined) {
    const bytes = Buffer.from(fetched.contentBase64, "base64")

    return {
      body: bytes,
      byteSize: bytes.byteLength,
      checksumSha256: createSha256(bytes),
    } satisfies ArtifactBody
  }

  return yield* Effect.fail(
    new ConnectorsInputError({
      field: "externalResourceId",
      message: "Fetched connector artifact content is required for materialization.",
    })
  )
})

function createMaterializationError(
  cause: unknown,
  operation: string,
  storageObjectId?: string
): ConnectorsMaterializationError {
  return new ConnectorsMaterializationError({
    cause,
    operation,
    storageObjectId,
  })
}

function deleteUploadedStorageObjectAfterDocumentFailureEffect(
  storage: StorageService<unknown>,
  input: {
    readonly error: ConnectorsMaterializationError
    readonly owner: StorageObjectOwner
    readonly storageObjectId: string
  }
) {
  return storage
    .deleteStorageObjectEffect({
      owner: input.owner,
      storageObjectId: input.storageObjectId,
    })
    .pipe(
      Effect.mapError((cleanupCause) =>
        createMaterializationError(
          {
            cleanupCause,
            materializationCause: input.error.cause,
            storageObjectId: input.storageObjectId,
          },
          "cleanupStorageObjectAfterDocumentVersionFailure",
          input.storageObjectId
        )
      ),
      Effect.flatMap(() => Effect.fail(input.error))
    )
}

function createSha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex")
}
