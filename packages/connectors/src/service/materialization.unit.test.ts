import { AccessDeniedError } from "@repo/access"
import { createAuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import { createDocumentsService } from "@repo/documents"
import { createMemoryDocumentsRepository } from "@repo/documents/testing"
import { StorageObjectRepositoryError, type StorageService } from "@repo/storage/core"
import { Effect } from "effect"
import { describe, expect, it, vi } from "vitest"

import { ConnectorsMaterializationError } from "../errors.js"
import { createMockConnectorProviderDefinition } from "../providers/index.js"
import {
  connectorsTestDate,
  createConnection,
  createConnectorAuthorization,
  createDocumentAuthorization,
  createMemoryStorageService,
  createSequenceIdFactory,
  createTestConnectorsService,
} from "../testing/index.js"
import type { ConnectorAccessAuthorizationInput } from "./types.js"

describe("connectors service materialization", () => {
  it("materializes fetched artifacts into storage and connector-backed document versions", async () => {
    const storage = createMemoryStorageService({
      createId: createSequenceIdFactory("obj_test"),
    })
    const documentsRepository = createMemoryDocumentsRepository()
    const auditService = createAuditService({
      getRepository: () => createMemoryAuditEventRepository(),
      now: () => connectorsTestDate,
    })
    const documents = createDocumentsService({
      audit: auditService,
      createDocumentId: createSequenceIdFactory("doc_test"),
      createVersionId: createSequenceIdFactory("docver_test"),
      getRepository: () => documentsRepository,
      now: () => connectorsTestDate,
      persistenceMode: "direct",
      storage: storage.service,
    })
    const { service } = createTestConnectorsService({
      audit: auditService,
      documents,
      storage: storage.service,
    })
    const connection = await createConnection(service, { status: "active" })
    await Effect.runPromise(
      service.syncConnectionEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        mode: "full",
        organizationId: connection.organizationId,
      })
    )
    const resources = await Effect.runPromise(
      service.listExternalResourcesEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        organizationId: connection.organizationId,
      })
    )
    const resource = resources.find((candidate) => candidate.displayName === "Security Policy.md")
    if (!resource) {
      throw new Error("Expected mock resource to be created.")
    }
    const document = await Effect.runPromise(
      documents.createDocumentEffect({
        authorization: createDocumentAuthorization(connection.organizationId),
        organizationId: connection.organizationId,
        sourceType: "connector",
        title: "Imported policy",
      })
    )

    const result = await Effect.runPromise(
      service.materializeArtifactEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        documentAuthorization: createDocumentAuthorization(connection.organizationId),
        documentId: document.id,
        externalResourceId: resource.id,
        organizationId: connection.organizationId,
      })
    )
    const rematerialized = await Effect.runPromise(
      service.materializeArtifactEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        documentAuthorization: createDocumentAuthorization(connection.organizationId),
        documentId: document.id,
        externalResourceId: resource.id,
        organizationId: connection.organizationId,
        rematerializationPolicy: "create_new_version",
      })
    )

    expect(result.artifact.externalResourceId).toBe(resource.id)
    expect(result.storageObject).toMatchObject({
      contentType: resource.mimeType,
      id: "obj_test_1",
      originalFilename: resource.displayName,
      organizationId: connection.organizationId,
      status: "available",
    })
    expect(result.storageObject.checksumSha256).toMatch(/^[a-f0-9]{64}$/)
    expect(storage.getContentText(result.storageObject.id)).toContain("# Security Policy")
    expect(result.documentVersion).toMatchObject({
      documentId: document.id,
      sourceType: "connector",
      storageObjectId: result.storageObject.id,
    })
    expect(rematerialized.documentVersion).toMatchObject({
      documentId: document.id,
      sourceType: "connector",
      storageObjectId: "obj_test_2",
    })
    expect(rematerialized.documentVersion.id).not.toBe(result.documentVersion.id)
  })

  it("materializes with only the connector materialize action delegated to an agent", async () => {
    const storage = createMemoryStorageService({
      createId: createSequenceIdFactory("obj_test"),
    })
    const documentsRepository = createMemoryDocumentsRepository()
    const auditService = createAuditService({
      getRepository: () => createMemoryAuditEventRepository(),
      now: () => connectorsTestDate,
    })
    const documents = createDocumentsService({
      audit: auditService,
      createDocumentId: createSequenceIdFactory("doc_test"),
      createVersionId: createSequenceIdFactory("docver_test"),
      getRepository: () => documentsRepository,
      now: () => connectorsTestDate,
      persistenceMode: "direct",
      storage: storage.service,
    })
    const { service } = createTestConnectorsService({
      audit: auditService,
      documents,
      storage: storage.service,
    })
    const connection = await createConnection(service, { status: "active" })
    await Effect.runPromise(
      service.syncConnectionEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        mode: "full",
        organizationId: connection.organizationId,
      })
    )
    const [resource] = await Effect.runPromise(
      service.listExternalResourcesEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        organizationId: connection.organizationId,
      })
    )
    if (!resource) {
      throw new Error("Expected mock resource to be created.")
    }
    const document = await Effect.runPromise(
      documents.createDocumentEffect({
        authorization: createDocumentAuthorization(connection.organizationId),
        organizationId: connection.organizationId,
        sourceType: "connector",
        title: "Agent imported policy",
      })
    )
    const materializeOnlyAuthorization = createAgentConnectorAuthorization(
      connection.organizationId,
      ["connectors.artifact.materialize"]
    )

    const directFetchError = await Effect.runPromise(
      Effect.flip(
        service.fetchArtifactEffect({
          authorization: materializeOnlyAuthorization,
          externalResourceId: resource.id,
          organizationId: connection.organizationId,
        })
      )
    )
    const result = await Effect.runPromise(
      service.materializeArtifactEffect({
        authorization: materializeOnlyAuthorization,
        documentAuthorization: materializeOnlyAuthorization,
        documentId: document.id,
        externalResourceId: resource.id,
        organizationId: connection.organizationId,
      })
    )

    expect(directFetchError).toBeInstanceOf(AccessDeniedError)
    expect(result.artifact.externalResourceId).toBe(resource.id)
    expect(result.storageObject).toMatchObject({
      id: "obj_test_1",
      status: "available",
    })
    expect(result.documentVersion).toMatchObject({
      documentId: document.id,
      sourceType: "connector",
      storageObjectId: result.storageObject.id,
    })
  })

  it("rejects missing and foreign document targets before provider, artifact, storage, or version side effects", async () => {
    const storage = createMemoryStorageService({
      createId: createSequenceIdFactory("obj_test"),
    })
    const provider = createMockConnectorProviderDefinition()
    const fetchArtifactEffect = vi.fn<typeof provider.fetchArtifactEffect>(
      provider.fetchArtifactEffect
    )
    const documentsRepository = createMemoryDocumentsRepository()
    const auditService = createAuditService({
      getRepository: () => createMemoryAuditEventRepository(),
      now: () => connectorsTestDate,
    })
    const documents = createDocumentsService({
      audit: auditService,
      createDocumentId: createSequenceIdFactory("doc_test"),
      createVersionId: createSequenceIdFactory("docver_test"),
      getRepository: () => documentsRepository,
      now: () => connectorsTestDate,
      persistenceMode: "direct",
      storage: storage.service,
    })
    const reserveStorageObjectEffect = vi.fn<typeof storage.service.reserveStorageObjectEffect>(
      storage.service.reserveStorageObjectEffect
    )
    const uploadReservedStorageObjectEffect = vi.fn<
      typeof storage.service.uploadReservedStorageObjectEffect
    >(storage.service.uploadReservedStorageObjectEffect)
    const createStorageBackedDocumentVersionEffect = vi.fn<
      typeof documents.createStorageBackedDocumentVersionEffect
    >(documents.createStorageBackedDocumentVersionEffect)
    const observedStorage = {
      ...storage.service,
      reserveStorageObjectEffect,
      uploadReservedStorageObjectEffect,
    } satisfies StorageService
    const observedDocuments = {
      ...documents,
      createStorageBackedDocumentVersionEffect,
    }
    const { service } = createTestConnectorsService({
      audit: auditService,
      documents: observedDocuments,
      providers: [{ ...provider, fetchArtifactEffect }],
      storage: observedStorage,
    })
    const connection = await createConnection(service, { status: "active" })
    await Effect.runPromise(
      service.syncConnectionEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        mode: "full",
        organizationId: connection.organizationId,
      })
    )
    const [resource] = await Effect.runPromise(
      service.listExternalResourcesEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        organizationId: connection.organizationId,
      })
    )
    if (!resource) {
      throw new Error("Expected mock resource to be created.")
    }
    const foreignDocument = await Effect.runPromise(
      documents.createDocumentEffect({
        authorization: createDocumentAuthorization("org_other"),
        organizationId: "org_other",
        sourceType: "connector",
        title: "Foreign policy",
      })
    )

    for (const documentId of ["doc_missing", foreignDocument.id]) {
      const error = await Effect.runPromise(
        Effect.flip(
          service.materializeArtifactEffect({
            authorization: createConnectorAuthorization(connection.organizationId),
            documentAuthorization: createDocumentAuthorization(connection.organizationId),
            documentId,
            externalResourceId: resource.id,
            organizationId: connection.organizationId,
          })
        )
      )
      expect(error).toBeInstanceOf(ConnectorsMaterializationError)
      expect(error).toMatchObject({
        operation: "validateDocumentTarget",
      })
    }
    const storageObjects = await Effect.runPromise(
      observedStorage.listStorageObjectsEffect({
        owner: {
          organizationId: connection.organizationId,
          type: "organization",
        },
      })
    )
    const connectorArtifacts = await Effect.runPromise(
      service.listExternalArtifactsEffect({
        organizationId: connection.organizationId,
      })
    )
    const auditEvents = await Effect.runPromise(
      auditService.listAuditEventsEffect({
        limit: 100,
        organizationId: connection.organizationId,
      })
    )

    expect(fetchArtifactEffect).not.toHaveBeenCalled()
    expect(connectorArtifacts).toEqual([])
    expect(reserveStorageObjectEffect).not.toHaveBeenCalled()
    expect(uploadReservedStorageObjectEffect).not.toHaveBeenCalled()
    expect(createStorageBackedDocumentVersionEffect).not.toHaveBeenCalled()
    expect(storageObjects).toEqual([])
    expect(auditEvents.map((event) => event.action)).not.toContain("connector.artifact.fetched")
    expect(auditEvents.map((event) => event.action)).not.toContain("document.version.created")
  })

  it("preserves the storage object id when the upload outcome is ambiguous", async () => {
    const storage = createMemoryStorageService({
      createId: createSequenceIdFactory("obj_test"),
    })
    const uploadCause = new StorageObjectRepositoryError({
      cause: new Error("availability transition unavailable after provider upload"),
      operation: "updateStorageObjectStatus:available",
    })
    const storageWithAmbiguousUpload = {
      ...storage.service,
      uploadReservedStorageObjectEffect: () => Effect.fail(uploadCause),
    } satisfies StorageService
    const documentsRepository = createMemoryDocumentsRepository()
    const auditService = createAuditService({
      getRepository: () => createMemoryAuditEventRepository(),
      now: () => connectorsTestDate,
    })
    const documents = createDocumentsService({
      audit: auditService,
      createDocumentId: createSequenceIdFactory("doc_test"),
      createVersionId: createSequenceIdFactory("docver_test"),
      getRepository: () => documentsRepository,
      now: () => connectorsTestDate,
      persistenceMode: "direct",
      storage: storageWithAmbiguousUpload,
    })
    const { service } = createTestConnectorsService({
      audit: auditService,
      documents,
      storage: storageWithAmbiguousUpload,
    })
    const connection = await createConnection(service, { status: "active" })
    await Effect.runPromise(
      service.syncConnectionEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        mode: "full",
        organizationId: connection.organizationId,
      })
    )
    const [resource] = await Effect.runPromise(
      service.listExternalResourcesEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        organizationId: connection.organizationId,
      })
    )
    if (!resource) {
      throw new Error("Expected mock resource to be created.")
    }
    const document = await Effect.runPromise(
      documents.createDocumentEffect({
        authorization: createDocumentAuthorization(connection.organizationId),
        organizationId: connection.organizationId,
        sourceType: "connector",
        title: "Ambiguous upload policy",
      })
    )

    const error = await Effect.runPromise(
      Effect.flip(
        service.materializeArtifactEffect({
          authorization: createConnectorAuthorization(connection.organizationId),
          documentAuthorization: createDocumentAuthorization(connection.organizationId),
          documentId: document.id,
          externalResourceId: resource.id,
          organizationId: connection.organizationId,
        })
      )
    )
    const storageObjects = await Effect.runPromise(
      storage.service.listStorageObjectsEffect({
        owner: {
          organizationId: connection.organizationId,
          type: "organization",
        },
      })
    )

    expect(error).toBeInstanceOf(ConnectorsMaterializationError)
    expect(error).toMatchObject({
      cause: uploadCause,
      operation: "uploadStorageObject",
      storageObjectId: "obj_test_1",
    })
    expect(storageObjects).toHaveLength(1)
    expect(storageObjects[0]).toMatchObject({
      id: "obj_test_1",
      status: "pending",
    })
  })

  it("deletes failed versions and preserves both causes when later cleanup fails", async () => {
    const storage = createMemoryStorageService({
      createId: createSequenceIdFactory("obj_test"),
    })
    const cleanupCause = new StorageObjectRepositoryError({
      cause: new Error("cleanup repository unavailable"),
      operation: "deleteStorageObject",
    })
    let cleanupAttempt = 0
    const storageWithFailedCleanup = {
      ...storage.service,
      deleteStorageObjectEffect: (input) => {
        cleanupAttempt += 1

        return cleanupAttempt === 1
          ? storage.service.deleteStorageObjectEffect(input)
          : Effect.fail(cleanupCause)
      },
    } satisfies StorageService
    const documentsRepository = createMemoryDocumentsRepository()
    const auditService = createAuditService({
      getRepository: () => createMemoryAuditEventRepository(),
      now: () => connectorsTestDate,
    })
    const documents = createDocumentsService({
      audit: auditService,
      createDocumentId: createSequenceIdFactory("doc_test"),
      createVersionId: createSequenceIdFactory("docver_test"),
      getRepository: () => documentsRepository,
      now: () => connectorsTestDate,
      persistenceMode: "direct",
      storage: storageWithFailedCleanup,
    })
    const documentsWithVersionFailure = {
      ...documents,
      createStorageBackedDocumentVersionEffect: (
        input: Parameters<typeof documents.createStorageBackedDocumentVersionEffect>[0]
      ) =>
        documents.createStorageBackedDocumentVersionEffect({
          ...input,
          documentId: "doc_missing_after_preflight",
        }),
    }
    const { service } = createTestConnectorsService({
      audit: auditService,
      documents: documentsWithVersionFailure,
      storage: storageWithFailedCleanup,
    })
    const connection = await createConnection(service, { status: "active" })
    await Effect.runPromise(
      service.syncConnectionEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        mode: "full",
        organizationId: connection.organizationId,
      })
    )
    const [resource] = await Effect.runPromise(
      service.listExternalResourcesEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        organizationId: connection.organizationId,
      })
    )
    if (!resource) {
      throw new Error("Expected mock resource to be created.")
    }
    const document = await Effect.runPromise(
      documents.createDocumentEffect({
        authorization: createDocumentAuthorization(connection.organizationId),
        organizationId: connection.organizationId,
        sourceType: "connector",
        title: "Cleanup failure policy",
      })
    )
    const cleanupSuccessError = await Effect.runPromise(
      Effect.flip(
        service.materializeArtifactEffect({
          authorization: createConnectorAuthorization(connection.organizationId),
          documentAuthorization: createDocumentAuthorization(connection.organizationId),
          documentId: document.id,
          externalResourceId: resource.id,
          organizationId: connection.organizationId,
        })
      )
    )
    const error = await Effect.runPromise(
      Effect.flip(
        service.materializeArtifactEffect({
          authorization: createConnectorAuthorization(connection.organizationId),
          documentAuthorization: createDocumentAuthorization(connection.organizationId),
          documentId: document.id,
          externalResourceId: resource.id,
          organizationId: connection.organizationId,
        })
      )
    )
    const storageObjects = await Effect.runPromise(
      storage.service.listStorageObjectsEffect({
        owner: {
          organizationId: connection.organizationId,
          type: "organization",
        },
      })
    )

    expect(error).toBeInstanceOf(ConnectorsMaterializationError)
    if (!(error instanceof ConnectorsMaterializationError)) {
      throw new Error("Expected connector materialization cleanup to fail.")
    }
    expect(cleanupSuccessError).toMatchObject({
      operation: "createDocumentVersion",
      storageObjectId: null,
    })
    expect(error.operation).toBe("cleanupStorageObjectAfterDocumentVersionFailure")
    expect(error.storageObjectId).toBe("obj_test_2")
    expect(error.cause).toMatchObject({
      cleanupCause,
      storageObjectId: "obj_test_2",
    })
    if (!isUnknownRecord(error.cause)) {
      throw new Error("Expected connector materialization failure details.")
    }
    expect(error.cause.materializationCause).toBeDefined()
    expect(storageObjects).toHaveLength(2)
    expect(storageObjects[0]).toMatchObject({
      id: "obj_test_1",
      status: "deleted",
    })
    expect(storageObjects[1]).toMatchObject({
      id: "obj_test_2",
      status: "available",
    })
  })
})

function isUnknownRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function createAgentConnectorAuthorization(
  organizationId: string,
  allowedActionIds: readonly string[]
): ConnectorAccessAuthorizationInput {
  return {
    actor: {
      agentProfileId: "agent_profile_connectors_test",
      agentRunId: "agent_run_connectors_test",
      organizationId,
      type: "agent",
      workspaceId: null,
    },
    allowedActionIds,
    permissionGrants: [
      { permissions: ["create"], resource: "connector_external_artifact" },
      { permissions: ["create"], resource: "document_version" },
      { permissions: ["create"], resource: "storage_object" },
    ],
  }
}
