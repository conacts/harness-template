import { Effect } from "effect"
import { and, eq } from "drizzle-orm"
import { afterEach, beforeAll, describe, expect, it } from "vitest"

import { auditEvent, exportArtifact, organization, storageObject, workspace } from "@repo/db/schema"
import {
  buildOrganization,
  buildStorageObject,
  buildWorkspace,
  cleanupTestDatabaseResources,
} from "@repo/db/testing"
import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"
import { AccessDeniedError } from "@repo/access"

import { exportAuditActions } from "./audit/index.js"
import {
  ExportAuditRecordError,
  ExportInputError,
  ExportSourceResourceNotFoundError,
} from "./errors.js"
import { createExportsService } from "./service.js"
import {
  createExportSourceResourceValidator,
  type ExportAccessAuthorizationInput,
} from "./service/index.js"

type DbClientModule = typeof import("@repo/db/client")

let dbClient: DbClientModule

const createdExportArtifactIds: string[] = []
const createdOrganizationIds: string[] = []
const createdStorageObjectIds: string[] = []
const createdWorkspaceIds: string[] = []

beforeAll(async () => {
  loadResolvedHarnessEnv()
  dbClient = await import("@repo/db/client")

  await dbClient.pool.query("select 1")
})

afterEach(async () => {
  await cleanupTestDatabaseResources(dbClient.pool, {
    exportArtifactIds: createdExportArtifactIds,
    organizationIds: createdOrganizationIds,
    storageObjectIds: createdStorageObjectIds,
    workspaceIds: createdWorkspaceIds,
  })

  createdExportArtifactIds.length = 0
  createdOrganizationIds.length = 0
  createdStorageObjectIds.length = 0
  createdWorkspaceIds.length = 0
})

describe("Exports service transactions", () => {
  it("commits export creation and required audit together", async () => {
    const runId = crypto.randomUUID().slice(0, 8)
    const setup = await createExportTestScope(runId)
    const exportArtifactId = `export_artifact_service_${runId}`
    const service = createExportsService({
      createId: () => exportArtifactId,
      now: () => new Date("2026-01-01T00:00:00.000Z"),
    })

    createdExportArtifactIds.push(exportArtifactId)

    const created = await Effect.runPromise(
      service.createExportEffect({
        authorization: createExportAuthorization(setup.organizationId),
        format: "markdown",
        organizationId: setup.organizationId,
        sourceResource: {
          id: "claim_service_1",
          type: "evidence.claim",
        },
        title: "Evidence Packet",
        workspaceId: setup.workspaceId,
      })
    )
    const auditRows = await listAuditEvents({
      action: exportAuditActions.created,
      organizationId: setup.organizationId,
      resourceId: exportArtifactId,
    })

    expect(created.id).toBe(exportArtifactId)
    expect(created.status).toBe("pending")
    expect(auditRows).toHaveLength(1)
    expect(auditRows[0]?.resourceType).toBe("export_artifact")
  })

  it("rolls back export creation when required audit fails", async () => {
    const runId = crypto.randomUUID().slice(0, 8)
    const setup = await createExportTestScope(runId)
    const exportArtifactId = `export_artifact_service_rollback_${runId}`
    const service = createExportsService({
      createId: () => exportArtifactId,
      now: () => new Date("2026-01-01T00:00:00.000Z"),
    })

    const error = await Effect.runPromise(
      Effect.flip(
        service.createExportEffect({
          authorization: createExportAuthorization(setup.organizationId),
          context: {
            requestId: "",
          },
          format: "markdown",
          organizationId: setup.organizationId,
          sourceResource: {
            id: "claim_service_1",
            type: "evidence.claim",
          },
          title: "Evidence Packet",
          workspaceId: setup.workspaceId,
        })
      )
    )
    const rows = await dbClient.db
      .select()
      .from(exportArtifact)
      .where(eq(exportArtifact.id, exportArtifactId))

    expect(error).toBeInstanceOf(ExportAuditRecordError)
    expect(rows).toHaveLength(0)
  })

  it("rejects export creation with workspaces from another organization", async () => {
    const runId = crypto.randomUUID().slice(0, 8)
    const setup = await createExportTestScope(runId)
    const otherOrganization = buildOrganization({
      id: `org_exports_service_workspace_${runId}_other`,
      slug: `exports-service-workspace-${runId}-other`,
    })
    const otherWorkspace = buildWorkspace({
      id: `workspace_exports_service_workspace_${runId}_other`,
      organizationId: otherOrganization.id,
      slug: `exports-service-workspace-${runId}-other`,
    })
    const exportArtifactId = `export_artifact_service_workspace_${runId}`
    const service = createExportsService({
      createId: () => exportArtifactId,
      now: () => new Date("2026-01-01T00:00:00.000Z"),
    })

    createdOrganizationIds.push(otherOrganization.id)
    createdWorkspaceIds.push(otherWorkspace.id)

    await dbClient.db.insert(organization).values(otherOrganization)
    await dbClient.db.insert(workspace).values(otherWorkspace)

    const error = await Effect.runPromise(
      Effect.flip(
        service.createExportEffect({
          authorization: createExportAuthorization(setup.organizationId),
          format: "markdown",
          organizationId: setup.organizationId,
          sourceResource: {
            id: "claim_service_1",
            type: "evidence.claim",
          },
          title: "Evidence Packet",
          workspaceId: otherWorkspace.id,
        })
      )
    )
    const rows = await dbClient.db
      .select()
      .from(exportArtifact)
      .where(eq(exportArtifact.id, exportArtifactId))
    const auditRows = await listAuditEvents({
      action: exportAuditActions.created,
      organizationId: setup.organizationId,
      resourceId: exportArtifactId,
    })

    expect(error).toBeInstanceOf(AccessDeniedError)
    if (!(error instanceof AccessDeniedError)) {
      throw new Error("Expected workspace ownership failure to be an access denial.")
    }

    expect(error.reasonCode).toBe("workspace_out_of_scope")
    expect(error.safeSummary).toBe("Workspace is outside the requested organization.")
    expect(rows).toHaveLength(0)
    expect(auditRows).toHaveLength(0)
  })

  it("rejects unresolved owner resources before export and audit persistence", async () => {
    const runId = crypto.randomUUID().slice(0, 8)
    const setup = await createExportTestScope(runId)
    const exportArtifactId = `export_artifact_source_missing_${runId}`
    const service = createExportsService({
      createId: () => exportArtifactId,
      sourceResources: createExportSourceResourceValidator({
        evidenceClaim: () => Effect.succeed(null),
      }),
    })

    const error = await Effect.runPromise(
      Effect.flip(
        service.createExportEffect({
          authorization: createExportAuthorization(setup.organizationId),
          format: "markdown",
          organizationId: setup.organizationId,
          sourceResource: {
            id: `eclaim_foreign_${runId}`,
            type: "evidence_claim",
          },
          title: "Foreign Evidence Packet",
          workspaceId: setup.workspaceId,
        })
      )
    )
    const rows = await dbClient.db
      .select()
      .from(exportArtifact)
      .where(eq(exportArtifact.id, exportArtifactId))
    const auditRows = await listAuditEvents({
      action: exportAuditActions.created,
      organizationId: setup.organizationId,
      resourceId: exportArtifactId,
    })

    expect(error).toBeInstanceOf(ExportSourceResourceNotFoundError)
    expect(rows).toHaveLength(0)
    expect(auditRows).toHaveLength(0)
  })

  it("commits completion and required audit together", async () => {
    const runId = crypto.randomUUID().slice(0, 8)
    const setup = await createExportTestScope(runId)
    const storageObjectId = await createExportStorageObject({
      organizationId: setup.organizationId,
      runId,
    })
    const exportArtifactId = `export_artifact_service_complete_${runId}`
    const service = createExportsService({
      createId: () => exportArtifactId,
      now: () => new Date("2026-01-01T00:00:00.000Z"),
    })

    createdExportArtifactIds.push(exportArtifactId)

    await Effect.runPromise(
      service.createExportEffect({
        authorization: createExportAuthorization(setup.organizationId),
        format: "markdown",
        organizationId: setup.organizationId,
        sourceResource: {
          id: "claim_service_1",
          type: "evidence.claim",
        },
        title: "Evidence Packet",
        workspaceId: setup.workspaceId,
      })
    )

    const completed = await Effect.runPromise(
      service.completeExportEffect({
        authorization: createExportAuthorization(setup.organizationId),
        byteSize: 1024,
        checksumSha256: "sha256:service-export",
        exportArtifactId,
        organizationId: setup.organizationId,
        storageObjectId,
      })
    )
    const auditRows = await listAuditEvents({
      action: exportAuditActions.completed,
      organizationId: setup.organizationId,
      resourceId: exportArtifactId,
    })

    expect(completed.status).toBe("completed")
    expect(completed.storageObjectId).toBe(storageObjectId)
    expect(auditRows).toHaveLength(1)
    expect(auditRows[0]?.targetId).toBe(storageObjectId)
  })

  it("rolls back completion when required audit fails", async () => {
    const runId = crypto.randomUUID().slice(0, 8)
    const setup = await createExportTestScope(runId)
    const storageObjectId = await createExportStorageObject({
      organizationId: setup.organizationId,
      runId,
    })
    const exportArtifactId = `export_artifact_service_complete_rollback_${runId}`
    const service = createExportsService({
      createId: () => exportArtifactId,
      now: () => new Date("2026-01-01T00:00:00.000Z"),
    })

    createdExportArtifactIds.push(exportArtifactId)

    await Effect.runPromise(
      service.createExportEffect({
        authorization: createExportAuthorization(setup.organizationId),
        format: "markdown",
        organizationId: setup.organizationId,
        sourceResource: {
          id: "claim_service_1",
          type: "evidence.claim",
        },
        title: "Evidence Packet",
        workspaceId: setup.workspaceId,
      })
    )

    const error = await Effect.runPromise(
      Effect.flip(
        service.completeExportEffect({
          authorization: createExportAuthorization(setup.organizationId),
          byteSize: 1024,
          checksumSha256: "sha256:service-export",
          context: {
            requestId: "",
          },
          exportArtifactId,
          organizationId: setup.organizationId,
          storageObjectId,
        })
      )
    )
    const rows = await dbClient.db
      .select()
      .from(exportArtifact)
      .where(eq(exportArtifact.id, exportArtifactId))

    expect(error).toBeInstanceOf(ExportAuditRecordError)
    expect(rows[0]?.status).toBe("pending")
    expect(rows[0]?.storageObjectId).toBeNull()
    expect(rows[0]?.completedAt).toBeNull()
  })

  it("commits export failure and required audit together", async () => {
    const runId = crypto.randomUUID().slice(0, 8)
    const setup = await createExportTestScope(runId)
    const exportArtifactId = `export_artifact_service_fail_${runId}`
    const failedAt = new Date("2026-01-01T00:02:00.000Z")
    const service = createExportsService({
      createId: () => exportArtifactId,
      now: () => new Date("2026-01-01T00:00:00.000Z"),
    })

    createdExportArtifactIds.push(exportArtifactId)

    await Effect.runPromise(
      service.createExportEffect({
        authorization: createExportAuthorization(setup.organizationId),
        format: "markdown",
        organizationId: setup.organizationId,
        sourceResource: {
          id: "claim_service_1",
          type: "evidence.claim",
        },
        title: "Evidence Packet",
        workspaceId: setup.workspaceId,
      })
    )

    const failed = await Effect.runPromise(
      service.failExportEffect({
        authorization: createExportAuthorization(setup.organizationId),
        errorCode: "render_failed",
        errorMessage: "Renderer rejected the export input.",
        exportArtifactId,
        failedAt,
        organizationId: setup.organizationId,
      })
    )
    const auditRows = await listAuditEvents({
      action: exportAuditActions.failed,
      organizationId: setup.organizationId,
      resourceId: exportArtifactId,
    })

    expect(failed.status).toBe("failed")
    expect(failed.errorCode).toBe("render_failed")
    expect(failed.errorMessage).toBe("Renderer rejected the export input.")
    expect(failed.failedAt).toEqual(failedAt)
    expect(auditRows).toHaveLength(1)
    expect(auditRows[0]?.outcome).toBe("failure")
  })

  it("rolls back export failure when required audit fails", async () => {
    const runId = crypto.randomUUID().slice(0, 8)
    const setup = await createExportTestScope(runId)
    const exportArtifactId = `export_artifact_service_fail_rollback_${runId}`
    const service = createExportsService({
      createId: () => exportArtifactId,
      now: () => new Date("2026-01-01T00:00:00.000Z"),
    })

    createdExportArtifactIds.push(exportArtifactId)

    await Effect.runPromise(
      service.createExportEffect({
        authorization: createExportAuthorization(setup.organizationId),
        format: "markdown",
        organizationId: setup.organizationId,
        sourceResource: {
          id: "claim_service_1",
          type: "evidence.claim",
        },
        title: "Evidence Packet",
        workspaceId: setup.workspaceId,
      })
    )

    const error = await Effect.runPromise(
      Effect.flip(
        service.failExportEffect({
          authorization: createExportAuthorization(setup.organizationId),
          context: {
            requestId: "",
          },
          errorCode: "render_failed",
          errorMessage: "Renderer rejected the export input.",
          exportArtifactId,
          organizationId: setup.organizationId,
        })
      )
    )
    const rows = await dbClient.db
      .select()
      .from(exportArtifact)
      .where(eq(exportArtifact.id, exportArtifactId))
    const auditRows = await listAuditEvents({
      action: exportAuditActions.failed,
      organizationId: setup.organizationId,
      resourceId: exportArtifactId,
    })

    expect(error).toBeInstanceOf(ExportAuditRecordError)
    expect(rows[0]?.status).toBe("pending")
    expect(rows[0]?.errorCode).toBeNull()
    expect(rows[0]?.errorMessage).toBeNull()
    expect(rows[0]?.failedAt).toBeNull()
    expect(auditRows).toHaveLength(0)
  })

  it("rejects completion with storage objects from another organization", async () => {
    const runId = crypto.randomUUID().slice(0, 8)
    const setup = await createExportTestScope(runId)
    const otherOrganization = buildOrganization({
      id: `org_exports_service_storage_${runId}_other`,
      slug: `exports-service-storage-${runId}-other`,
    })
    createdOrganizationIds.push(otherOrganization.id)

    await dbClient.db.insert(organization).values(otherOrganization)

    const otherStorageObjectId = await createExportStorageObject({
      id: `obj_exports_service_storage_${runId}_other`,
      organizationId: otherOrganization.id,
      runId,
    })
    const exportArtifactId = `export_artifact_service_storage_${runId}`
    const service = createExportsService({
      createId: () => exportArtifactId,
      now: () => new Date("2026-01-01T00:00:00.000Z"),
    })

    createdExportArtifactIds.push(exportArtifactId)

    await Effect.runPromise(
      service.createExportEffect({
        authorization: createExportAuthorization(setup.organizationId),
        format: "markdown",
        organizationId: setup.organizationId,
        sourceResource: {
          id: "claim_service_1",
          type: "evidence.claim",
        },
        title: "Evidence Packet",
        workspaceId: setup.workspaceId,
      })
    )

    const error = await Effect.runPromise(
      Effect.flip(
        service.completeExportEffect({
          authorization: createExportAuthorization(setup.organizationId),
          byteSize: 1024,
          checksumSha256: "sha256:service-export",
          exportArtifactId,
          organizationId: setup.organizationId,
          storageObjectId: otherStorageObjectId,
        })
      )
    )
    const rows = await dbClient.db
      .select()
      .from(exportArtifact)
      .where(eq(exportArtifact.id, exportArtifactId))
    const auditRows = await listAuditEvents({
      action: exportAuditActions.completed,
      organizationId: setup.organizationId,
      resourceId: exportArtifactId,
    })

    expect(error).toBeInstanceOf(ExportInputError)
    if (!(error instanceof ExportInputError)) {
      throw new Error("Expected storage ownership failure to be an input error.")
    }

    expect(error.field).toBe("storageObjectId")
    expect(rows[0]?.status).toBe("pending")
    expect(rows[0]?.storageObjectId).toBeNull()
    expect(auditRows).toHaveLength(0)
  })

  it("rejects completion with storage objects that are not available export bytes", async () => {
    const runId = crypto.randomUUID().slice(0, 8)
    const setup = await createExportTestScope(runId)
    const storageObjectId = await createExportStorageObject({
      organizationId: setup.organizationId,
      runId,
      status: "pending",
    })
    const exportArtifactId = `export_artifact_service_storage_invalid_${runId}`
    const service = createExportsService({
      createId: () => exportArtifactId,
      now: () => new Date("2026-01-01T00:00:00.000Z"),
    })

    createdExportArtifactIds.push(exportArtifactId)

    await Effect.runPromise(
      service.createExportEffect({
        authorization: createExportAuthorization(setup.organizationId),
        format: "markdown",
        organizationId: setup.organizationId,
        sourceResource: {
          id: "claim_service_1",
          type: "evidence.claim",
        },
        title: "Evidence Packet",
        workspaceId: setup.workspaceId,
      })
    )

    const error = await Effect.runPromise(
      Effect.flip(
        service.completeExportEffect({
          authorization: createExportAuthorization(setup.organizationId),
          byteSize: 1024,
          checksumSha256: "sha256:service-export",
          exportArtifactId,
          organizationId: setup.organizationId,
          storageObjectId,
        })
      )
    )
    const rows = await dbClient.db
      .select()
      .from(exportArtifact)
      .where(eq(exportArtifact.id, exportArtifactId))
    const auditRows = await listAuditEvents({
      action: exportAuditActions.completed,
      organizationId: setup.organizationId,
      resourceId: exportArtifactId,
    })

    expect(error).toBeInstanceOf(ExportInputError)
    if (!(error instanceof ExportInputError)) {
      throw new Error("Expected storage validation failure to be an input error.")
    }

    expect(error.field).toBe("storageObjectId")
    expect(rows[0]?.status).toBe("pending")
    expect(rows[0]?.storageObjectId).toBeNull()
    expect(auditRows).toHaveLength(0)
  })

  it("rejects every remaining ineligible export storage object before export or audit commits", async () => {
    const runId = crypto.randomUUID().slice(0, 8)
    const setup = await createExportTestScope(runId)
    const wrongPurposeStorageObjectId = await createExportStorageObject({
      id: `obj_exports_service_storage_${runId}_purpose`,
      organizationId: setup.organizationId,
      purpose: "document",
      runId,
    })
    const byteSizeMismatchStorageObjectId = await createExportStorageObject({
      byteSize: 2048,
      id: `obj_exports_service_storage_${runId}_size`,
      organizationId: setup.organizationId,
      runId,
    })
    const checksumMismatchStorageObjectId = await createExportStorageObject({
      checksumSha256: "sha256:other-export",
      id: `obj_exports_service_storage_${runId}_checksum`,
      organizationId: setup.organizationId,
      runId,
    })
    const exportArtifactId = `export_artifact_service_storage_matrix_${runId}`
    const service = createExportsService({
      createId: () => exportArtifactId,
      now: () => new Date("2026-01-01T00:00:00.000Z"),
    })

    createdExportArtifactIds.push(exportArtifactId)

    await Effect.runPromise(
      service.createExportEffect({
        authorization: createExportAuthorization(setup.organizationId),
        format: "markdown",
        organizationId: setup.organizationId,
        sourceResource: {
          id: "claim_service_1",
          type: "evidence.claim",
        },
        title: "Evidence Packet",
        workspaceId: setup.workspaceId,
      })
    )

    const ineligibleStorageObjectIds = [
      `obj_exports_service_storage_${runId}_missing`,
      wrongPurposeStorageObjectId,
      byteSizeMismatchStorageObjectId,
      checksumMismatchStorageObjectId,
    ]

    for (const storageObjectId of ineligibleStorageObjectIds) {
      const error = await Effect.runPromise(
        Effect.flip(
          service.completeExportEffect({
            authorization: createExportAuthorization(setup.organizationId),
            byteSize: 1024,
            checksumSha256: "sha256:service-export",
            exportArtifactId,
            organizationId: setup.organizationId,
            storageObjectId,
          })
        )
      )

      expect(error).toBeInstanceOf(ExportInputError)
      if (!(error instanceof ExportInputError)) {
        throw new Error("Expected storage validation failure to be an input error.")
      }

      expect(error.field).toBe("storageObjectId")
    }

    const rows = await dbClient.db
      .select()
      .from(exportArtifact)
      .where(eq(exportArtifact.id, exportArtifactId))
    const auditRows = await listAuditEvents({
      action: exportAuditActions.completed,
      organizationId: setup.organizationId,
      resourceId: exportArtifactId,
    })

    expect(rows[0]?.status).toBe("pending")
    expect(rows[0]?.storageObjectId).toBeNull()
    expect(auditRows).toHaveLength(0)
  })
})

async function createExportTestScope(
  runId: string
): Promise<{ readonly organizationId: string; readonly workspaceId: string }> {
  const organizationRecord = buildOrganization({
    id: `org_exports_service_${runId}`,
    slug: `exports-service-${runId}`,
  })
  const workspaceRecord = buildWorkspace({
    id: `workspace_exports_service_${runId}`,
    organizationId: organizationRecord.id,
    slug: `exports-service-${runId}`,
  })

  createdOrganizationIds.push(organizationRecord.id)
  createdWorkspaceIds.push(workspaceRecord.id)

  await dbClient.db.insert(organization).values(organizationRecord)
  await dbClient.db.insert(workspace).values(workspaceRecord)

  return {
    organizationId: organizationRecord.id,
    workspaceId: workspaceRecord.id,
  }
}

function createExportAuthorization(organizationId: string): ExportAccessAuthorizationInput {
  return {
    actor: {
      apiKeyId: `key_${organizationId}`,
      configId: "org_test",
      environment: "test",
      organizationId,
      type: "api_key",
    },
    permissionGrants: [
      {
        permissions: ["create", "update"],
        resource: "export_artifact",
      },
    ],
  }
}

async function createExportStorageObject(input: {
  readonly byteSize?: number
  readonly checksumSha256?: string
  readonly id?: string
  readonly organizationId: string
  readonly purpose?: string
  readonly runId: string
  readonly status?: NonNullable<Parameters<typeof buildStorageObject>[0]["status"]>
}): Promise<string> {
  const record = buildStorageObject({
    availableAt: new Date("2026-01-01T00:01:00.000Z"),
    byteSize: input.byteSize ?? 1024,
    checksumSha256: input.checksumSha256 ?? "sha256:service-export",
    contentType: "text/markdown",
    id: input.id ?? `obj_exports_service_${input.runId}`,
    organizationId: input.organizationId,
    ownerId: input.organizationId,
    ownerType: "organization",
    purpose: input.purpose ?? "export",
    status: input.status ?? "available",
  })

  createdStorageObjectIds.push(record.id)

  await dbClient.db.insert(storageObject).values(record)

  return record.id
}

async function listAuditEvents(input: {
  readonly action: string
  readonly organizationId: string
  readonly resourceId: string
}) {
  return dbClient.db
    .select()
    .from(auditEvent)
    .where(
      and(
        eq(auditEvent.action, input.action),
        eq(auditEvent.organizationId, input.organizationId),
        eq(auditEvent.resourceId, input.resourceId)
      )
    )
}
