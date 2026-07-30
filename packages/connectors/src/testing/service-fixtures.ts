import { createAuditService, type AuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import type { DocumentsAccessAuthorizationInput, DocumentsService } from "@repo/documents"
import {
  createStorageObjectKey,
  normalizeStorageObjectOwner,
  StorageObjectInputError,
  StorageObjectNotFoundError,
  type ReadStorageObjectTextResult,
  type ReserveStorageObjectInput,
  type StorageObjectOwner,
  type StorageObjectRecord,
  type StorageService,
  type UploadReservedStorageObjectInput,
  type UploadReservedStorageObjectResult,
} from "@repo/storage/core"
import { Effect } from "effect"

import { ConnectorsProviderError } from "../errors.js"
import type { ConnectorProviderDefinition } from "../providers/index.js"
import { createConnectorsService, type CreateConnectorsServiceOptions } from "../service/index.js"
import type { ConnectorAccessAuthorizationInput } from "../service/types.js"
import { createMemoryConnectorsRepository } from "./repository.js"
import { connectorsTestDate } from "./types.js"
import type { CreateMemoryConnectorsRepositoryOptions } from "./repository.js"

export type CreateTestConnectorsServiceOptions = Pick<
  CreateConnectorsServiceOptions,
  "maxArtifactBytes" | "providers" | "storage"
> & {
  readonly audit?: AuditService
  readonly documents?: DocumentsService
  readonly repository?: CreateMemoryConnectorsRepositoryOptions
}

export function createTestConnectorsService(options: CreateTestConnectorsServiceOptions = {}) {
  const repository = createMemoryConnectorsRepository(options.repository)
  const auditRepository = createMemoryAuditEventRepository()
  const auditService =
    options.audit ??
    createAuditService({
      getRepository: () => auditRepository,
      now: () => connectorsTestDate,
    })

  return {
    auditService,
    persistenceMode: "direct" as const,
    repository,
    service: createConnectorsService({
      audit: auditService,
      createArtifactId: createSequenceIdFactory("connart_test"),
      createConnectionId: createSequenceIdFactory("conn_test"),
      createCursorId: createSequenceIdFactory("conncursor_test"),
      createExternalResourceId: createSequenceIdFactory("connres_test"),
      createSyncJobId: createSequenceIdFactory("connsync_test"),
      documents: options.documents,
      getRepository: () => repository,
      maxArtifactBytes: options.maxArtifactBytes,
      now: () => connectorsTestDate,
      persistenceMode: "direct",
      providers: options.providers,
      storage: options.storage,
    }),
  }
}

export function createOversizedArtifactProvider(): ConnectorProviderDefinition {
  return {
    checkHealthEffect: () =>
      Effect.succeed({
        healthMessage: "Oversized artifact fixture provider is reachable.",
        healthStatus: "healthy",
      }),
    displayName: "Oversized artifact fixture provider",
    fetchArtifactEffect: () =>
      Effect.succeed({
        byteSize: 10,
        contentText: "hello",
        contentType: "text/plain",
        originalFilename: "Large Evidence.txt",
        providerVersion: "large_rev_001",
        status: "available",
      }),
    id: "mock",
    syncEffect: () =>
      Effect.succeed({
        artifactCount: 0,
        resources: [],
      }),
  }
}

export function createCursorInvalidProvider(): ConnectorProviderDefinition {
  return {
    checkHealthEffect: () =>
      Effect.succeed({
        healthMessage: "Cursor invalid fixture provider is reachable.",
        healthStatus: "healthy",
      }),
    displayName: "Cursor invalid fixture provider",
    fetchArtifactEffect: () =>
      Effect.fail(
        new ConnectorsProviderError({
          code: "CONNECTOR_CURSOR_INVALID",
          message: "Connector cursor is invalid.",
          operation: "fetch_artifact",
          providerId: "mock",
        })
      ),
    id: "mock",
    syncEffect: () =>
      Effect.fail(
        new ConnectorsProviderError({
          code: "CONNECTOR_CURSOR_INVALID",
          message: "Connector cursor is invalid.",
          operation: "sync",
          providerId: "mock",
        })
      ),
  }
}

export async function createConnection(
  service: ReturnType<typeof createConnectorsService>,
  overrides: Partial<Parameters<typeof service.createConnectionEffect>[0]> = {}
) {
  const organizationId = overrides.organizationId ?? "org_connectors"

  return Effect.runPromise(
    service.createConnectionEffect({
      authorization: createConnectorAuthorization(organizationId),
      credentialRef: {
        id: "fixture_account_123",
        type: "test_fixture",
      },
      displayName: "Security Drive",
      organizationId,
      providerId: "mock",
      ...overrides,
    })
  )
}

export function createSequenceIdFactory(prefix: string): () => string {
  let index = 0

  return () => `${prefix}_${++index}`
}

export function createDocumentAuthorization(
  organizationId: string
): DocumentsAccessAuthorizationInput {
  return {
    actor: {
      apiKeyId: "key_connectors_test",
      configId: "org_test",
      environment: "test",
      organizationId,
      type: "api_key",
    },
    permissionGrants: [
      { permissions: ["create"], resource: "document" },
      { permissions: ["create", "parse"], resource: "document_version" },
    ],
  }
}

export function createConnectorAuthorization(
  organizationId: string,
  permissionGrants: ConnectorAccessAuthorizationInput["permissionGrants"] = [
    { permissions: ["create", "read", "update"], resource: "connector_connection" },
    { permissions: ["create"], resource: "connector_external_artifact" },
    { permissions: ["create", "read"], resource: "connector_external_resource" },
    { permissions: ["create"], resource: "connector_sync_job" },
    { permissions: ["create"], resource: "document_version" },
    { permissions: ["create"], resource: "storage_object" },
  ]
): ConnectorAccessAuthorizationInput {
  return {
    actor: {
      apiKeyId: "key_connectors_test",
      configId: "org_test",
      environment: "test",
      organizationId,
      type: "api_key",
    },
    permissionGrants,
  }
}

export function createMemoryStorageService(options: { readonly createId: () => string }): {
  readonly getContentText: (storageObjectId: string) => string | undefined
  readonly service: StorageService
} {
  const recordsById = new Map<string, StorageObjectRecord>()
  const contentById = new Map<string, string>()

  const getStorageObjectEffect: StorageService["getStorageObjectEffect"] = (input) =>
    Effect.gen(function* () {
      const record = recordsById.get(input.storageObjectId)
      const owner = normalizeStorageObjectOwner(input.owner)

      if (
        !record ||
        record.organizationId !== owner.organizationId ||
        record.ownerId !== owner.ownerId ||
        record.ownerType !== owner.ownerType
      ) {
        return yield* Effect.fail(
          new StorageObjectNotFoundError({
            storageObjectId: input.storageObjectId,
          })
        )
      }

      return record
    })

  const updateStatusEffect = (input: {
    readonly checksumSha256?: string | null
    readonly owner: StorageObjectOwner
    readonly status: StorageObjectRecord["status"]
    readonly storageObjectId: string
  }) =>
    Effect.gen(function* () {
      const record = yield* getStorageObjectEffect(input)
      const updated = {
        ...record,
        availableAt: input.status === "available" ? connectorsTestDate : null,
        checksumSha256: input.checksumSha256 ?? record.checksumSha256,
        deletedAt: input.status === "deleted" ? connectorsTestDate : null,
        status: input.status,
        updatedAt: connectorsTestDate,
      } satisfies StorageObjectRecord

      recordsById.set(updated.id, updated)

      return updated
    })

  const service: StorageService = {
    deleteStorageObjectEffect: (input) =>
      updateStatusEffect({
        owner: input.owner,
        status: "deleted",
        storageObjectId: input.storageObjectId,
      }),
    getStorageObjectEffect,
    listStorageObjectsEffect: (input) =>
      Effect.sync(() => {
        const owner = normalizeStorageObjectOwner(input.owner)

        return [...recordsById.values()].filter(
          (record) =>
            record.organizationId === owner.organizationId &&
            record.ownerId === owner.ownerId &&
            record.ownerType === owner.ownerType
        )
      }),
    markStorageObjectAvailableEffect: (input) =>
      updateStatusEffect({
        checksumSha256: input.checksumSha256,
        owner: input.owner,
        status: "available",
        storageObjectId: input.storageObjectId,
      }),
    markStorageObjectDeletedEffect: (input) =>
      updateStatusEffect({
        owner: input.owner,
        status: "deleted",
        storageObjectId: input.storageObjectId,
      }),
    markStorageObjectFailedEffect: (input) =>
      updateStatusEffect({
        owner: input.owner,
        status: "failed",
        storageObjectId: input.storageObjectId,
      }),
    readStorageObjectTextEffect: (input) =>
      Effect.gen(function* () {
        const record = yield* getStorageObjectEffect(input)
        const contentText = contentById.get(record.id)

        if (contentText === undefined) {
          return yield* Effect.fail(
            new StorageObjectInputError({
              field: "storageObjectId",
              message: "Storage object test content is missing.",
            })
          )
        }

        return {
          contentText,
          storageObject: record,
        } satisfies ReadStorageObjectTextResult
      }),
    reserveStorageObjectEffect: (input: ReserveStorageObjectInput) =>
      Effect.sync(() => {
        const id = options.createId()
        const owner = normalizeStorageObjectOwner(input.owner)
        const record = {
          availableAt: null,
          bucket: input.bucket ?? "default",
          byteSize: input.byteSize,
          checksumSha256: input.checksumSha256 ?? null,
          contentType: input.contentType,
          createdAt: connectorsTestDate,
          createdByUserId: input.createdByUserId ?? null,
          deletedAt: null,
          id,
          objectKey:
            input.objectKey ??
            createStorageObjectKey({
              id,
              originalFilename: input.originalFilename,
              owner: input.owner,
              purpose: input.purpose,
            }),
          organizationId: owner.organizationId,
          originalFilename: input.originalFilename ?? null,
          ownerId: owner.ownerId,
          ownerType: owner.ownerType,
          provider: input.provider ?? "vercel_blob",
          purpose: input.purpose,
          status: "pending",
          uploadAttemptedAt: null,
          uploadSettledAt: null,
          updatedAt: connectorsTestDate,
          visibility: input.visibility ?? "organization",
        } satisfies StorageObjectRecord

        recordsById.set(record.id, record)

        return record
      }),
    uploadReservedStorageObjectEffect: (input: UploadReservedStorageObjectInput) =>
      Effect.gen(function* () {
        const record = yield* getStorageObjectEffect(input)
        const contentText = yield* storageBodyToTextEffect(input.body)

        if (Buffer.byteLength(contentText, "utf8") !== record.byteSize) {
          return yield* Effect.fail(
            new StorageObjectInputError({
              field: "byteSize",
              message: "Storage upload body byte size does not match reserved metadata.",
            })
          )
        }

        contentById.set(record.id, contentText)
        const storageObject = yield* updateStatusEffect({
          checksumSha256: input.checksumSha256 ?? record.checksumSha256,
          owner: input.owner,
          status: "available",
          storageObjectId: input.storageObjectId,
        })

        return {
          storageObject,
          upload: {
            contentDisposition: `attachment; filename="${record.originalFilename ?? record.id}"`,
            contentType: record.contentType,
            downloadUrl: `https://example.invalid/${record.objectKey}`,
            etag: `test-${record.id}`,
            pathname: record.objectKey,
            url: `https://example.invalid/${record.objectKey}`,
          },
        } satisfies UploadReservedStorageObjectResult
      }),
  }

  return {
    getContentText: (storageObjectId) => contentById.get(storageObjectId),
    service,
  }
}

function storageBodyToTextEffect(body: UploadReservedStorageObjectInput["body"]) {
  if (typeof body === "string") {
    return Effect.succeed(body)
  }

  if (body instanceof Uint8Array) {
    return Effect.succeed(new TextDecoder().decode(body))
  }

  if (body instanceof ArrayBuffer) {
    return Effect.succeed(new TextDecoder().decode(body))
  }

  if (body instanceof Blob) {
    return Effect.tryPromise({
      try: () => body.text(),
      catch: (cause) =>
        new StorageObjectInputError({
          field: "body",
          message: `Storage upload body could not be read: ${String(cause)}`,
        }),
    })
  }

  return Effect.fail(
    new StorageObjectInputError({
      field: "body",
      message: "Storage upload body test helper supports text and byte bodies only.",
    })
  )
}
