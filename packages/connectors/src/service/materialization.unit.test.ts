import { AccessDeniedError } from "@repo/access"
import { createAuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import { createDocumentsService } from "@repo/documents"
import { createMemoryDocumentsRepository } from "@repo/documents/testing"
import { StorageObjectRepositoryError, type StorageService } from "@repo/storage"
import { Effect } from "effect"
import { describe, expect, it } from "vitest"

import { ConnectorsMaterializationError } from "../errors.js"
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

  it("deletes uploaded storage when connector document version creation fails", async () => {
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

    const error = await Effect.runPromise(
      Effect.flip(
        service.materializeArtifactEffect({
          authorization: createConnectorAuthorization(connection.organizationId),
          documentAuthorization: createDocumentAuthorization(connection.organizationId),
          documentId: "doc_missing",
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
      operation: "createDocumentVersion",
    })
    expect(storageObjects).toHaveLength(1)
    expect(storageObjects[0]).toMatchObject({
      id: "obj_test_1",
      status: "deleted",
    })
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

    const error = await Effect.runPromise(
      Effect.flip(
        service.materializeArtifactEffect({
          authorization: createConnectorAuthorization(connection.organizationId),
          documentAuthorization: createDocumentAuthorization(connection.organizationId),
          documentId: "doc_unused",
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

  it("preserves both failures and the storage object id when foreground cleanup fails", async () => {
    const storage = createMemoryStorageService({
      createId: createSequenceIdFactory("obj_test"),
    })
    const cleanupCause = new StorageObjectRepositoryError({
      cause: new Error("cleanup repository unavailable"),
      operation: "deleteStorageObject",
    })
    const storageWithFailedCleanup = {
      ...storage.service,
      deleteStorageObjectEffect: () => Effect.fail(cleanupCause),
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
      storage: storageWithFailedCleanup,
    })
    const { service } = createTestConnectorsService({
      audit: auditService,
      documents,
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

    const error = await Effect.runPromise(
      Effect.flip(
        service.materializeArtifactEffect({
          authorization: createConnectorAuthorization(connection.organizationId),
          documentAuthorization: createDocumentAuthorization(connection.organizationId),
          documentId: "doc_missing",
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
      cause: {
        cleanupCause,
        materializationCause: expect.anything(),
        storageObjectId: "obj_test_1",
      },
      operation: "cleanupStorageObjectAfterDocumentVersionFailure",
      storageObjectId: "obj_test_1",
    })
    expect(storageObjects).toHaveLength(1)
    expect(storageObjects[0]).toMatchObject({
      id: "obj_test_1",
      status: "available",
    })
  })
})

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
