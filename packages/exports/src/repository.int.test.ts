import { Effect } from "effect"
import { afterEach, beforeAll, describe, expect, it } from "vitest"

import { organization, storageObject, workspace } from "@repo/db/schema"
import {
  buildOrganization,
  buildStorageObject,
  buildWorkspace,
  cleanupTestDatabaseResources,
} from "@repo/db/testing"
import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"

import { ExportRepositoryError } from "./errors.js"
import { createDrizzleExportsRepository, type ExportsRepository } from "./repository.js"

type DbClientModule = typeof import("@repo/db/client")

let dbClient: DbClientModule
let repository: ExportsRepository

const createdExportArtifactIds: string[] = []
const createdExportStorageCleanupRequestIds: string[] = []
const createdOrganizationIds: string[] = []
const createdStorageObjectIds: string[] = []
const createdWorkspaceIds: string[] = []

beforeAll(async () => {
  loadResolvedHarnessEnv()
  dbClient = await import("@repo/db/client")
  repository = createDrizzleExportsRepository(dbClient.db)

  await dbClient.pool.query("select 1")
})

afterEach(async () => {
  await cleanupTestDatabaseResources(dbClient.pool, {
    exportArtifactIds: createdExportArtifactIds,
    exportStorageCleanupRequestIds: createdExportStorageCleanupRequestIds,
    organizationIds: createdOrganizationIds,
    storageObjectIds: createdStorageObjectIds,
    workspaceIds: createdWorkspaceIds,
  })

  createdExportArtifactIds.length = 0
  createdExportStorageCleanupRequestIds.length = 0
  createdOrganizationIds.length = 0
  createdStorageObjectIds.length = 0
  createdWorkspaceIds.length = 0
})

describe("Drizzle exports repository", () => {
  it("uses complete deterministic tuples for artifacts and cleanup requests", async () => {
    const runId = crypto.randomUUID().slice(0, 8)
    const testOrganization = buildOrganization({
      id: `org_exports_order_${runId}`,
      slug: `exports-order-${runId}`,
    })
    const timestamp = new Date("2026-07-28T00:00:00.000Z")
    const orderSuffixes = ["x_a", "x😀", "x-a", "x\uE000", "xé"]
    const orderingArtifactId = `export_artifact_order_${runId}_x_a`
    const artifactIds = orderSuffixes.map((suffix) => `export_artifact_order_${runId}_${suffix}`)
    const cleanupIds = orderSuffixes.map(
      (suffix) => `export_storage_cleanup_order_${runId}_${suffix}`
    )
    const exportStorageObject = buildStorageObject({
      contentType: "text/markdown",
      id: `obj_exports_order_${runId}`,
      organizationId: testOrganization.id,
      ownerId: testOrganization.id,
      ownerType: "organization",
      purpose: "export",
    })

    createdExportArtifactIds.push(...artifactIds)
    createdExportStorageCleanupRequestIds.push(...cleanupIds)
    createdOrganizationIds.push(testOrganization.id)
    createdStorageObjectIds.push(exportStorageObject.id)

    await dbClient.db.insert(organization).values(testOrganization)
    await dbClient.db.insert(storageObject).values(exportStorageObject)
    for (const id of artifactIds) {
      await Effect.runPromise(
        repository.createExportArtifactEffect(
          createExportArtifactInput(testOrganization.id, {
            createdAt: timestamp,
            id,
            updatedAt: timestamp,
          })
        )
      )
    }
    for (const [index, id] of cleanupIds.entries()) {
      await Effect.runPromise(
        repository.createExportStorageCleanupRequestEffect({
          createdAt: timestamp,
          exportArtifactId: orderingArtifactId,
          id,
          idempotencyKey: `export.storage.cleanup:order:${runId}:${index}`,
          organizationId: testOrganization.id,
          reason: "completion_failed",
          storageObjectId: exportStorageObject.id,
          updatedAt: timestamp,
        })
      )
    }

    const artifacts = await Effect.runPromise(
      repository.listExportArtifactsEffect({
        limit: 10,
        organizationId: testOrganization.id,
      })
    )
    const readyCleanupRequests = await Effect.runPromise(
      repository.listReadyExportStorageCleanupRequestsEffect({
        now: timestamp,
      })
    )
    const relevantCleanupIds = readyCleanupRequests
      .map((record) => record.id)
      .filter((id) => cleanupIds.includes(id))

    expect(artifacts.map((record) => record.id)).toEqual([
      `export_artifact_order_${runId}_x😀`,
      `export_artifact_order_${runId}_x\uE000`,
      `export_artifact_order_${runId}_xé`,
      `export_artifact_order_${runId}_x_a`,
      `export_artifact_order_${runId}_x-a`,
    ])
    expect(relevantCleanupIds).toEqual([
      `export_storage_cleanup_order_${runId}_x-a`,
      `export_storage_cleanup_order_${runId}_x_a`,
      `export_storage_cleanup_order_${runId}_xé`,
      `export_storage_cleanup_order_${runId}_x\uE000`,
      `export_storage_cleanup_order_${runId}_x😀`,
    ])
  })

  it("persists and lists export artifact records by organization", async () => {
    const runId = crypto.randomUUID().slice(0, 8)
    const primaryOrganization = buildOrganization({
      id: `org_exports_repo_${runId}_primary`,
      slug: `exports-repo-${runId}-primary`,
    })
    const otherOrganization = buildOrganization({
      id: `org_exports_repo_${runId}_other`,
      slug: `exports-repo-${runId}-other`,
    })
    const primaryWorkspace = buildWorkspace({
      id: `workspace_exports_repo_${runId}`,
      organizationId: primaryOrganization.id,
      slug: `exports-repo-${runId}`,
    })
    const exportStorageObject = buildStorageObject({
      availableAt: new Date("2026-01-01T00:01:00.000Z"),
      checksumSha256: "sha256:repo-export",
      contentType: "text/markdown",
      id: `obj_exports_repo_${runId}`,
      organizationId: primaryOrganization.id,
      ownerId: primaryOrganization.id,
      ownerType: "organization",
      purpose: "export",
      status: "available",
    })

    createdOrganizationIds.push(primaryOrganization.id, otherOrganization.id)
    createdStorageObjectIds.push(exportStorageObject.id)
    createdWorkspaceIds.push(primaryWorkspace.id)

    await dbClient.db.insert(organization).values([primaryOrganization, otherOrganization])
    await dbClient.db.insert(workspace).values(primaryWorkspace)
    await dbClient.db.insert(storageObject).values(exportStorageObject)

    const primaryExport = createExportArtifactInput(primaryOrganization.id, {
      id: `export_artifact_repo_${runId}_primary`,
      workspaceId: primaryWorkspace.id,
    })
    const organizationExport = createExportArtifactInput(primaryOrganization.id, {
      fileName: "evidence-packet.json",
      format: "json",
      id: `export_artifact_repo_${runId}_organization`,
      metadataJson: { fixture: "repository-test" },
      mimeType: "application/json",
      title: "Evidence Packet JSON",
    })
    const otherExport = createExportArtifactInput(otherOrganization.id, {
      id: `export_artifact_repo_${runId}_other`,
    })

    createdExportArtifactIds.push(primaryExport.id, organizationExport.id, otherExport.id)

    const created = await Effect.runPromise(repository.createExportArtifactEffect(primaryExport))
    const createdOrganizationExport = await Effect.runPromise(
      repository.createExportArtifactEffect(organizationExport)
    )

    await Effect.runPromise(repository.createExportArtifactEffect(otherExport))
    const completed = await Effect.runPromise(
      repository.completeExportArtifactEffect({
        byteSize: 1024,
        checksumSha256: "sha256:repo-export",
        completedAt: new Date("2026-01-01T00:02:00.000Z"),
        exportArtifactId: primaryExport.id,
        organizationId: primaryOrganization.id,
        storageObjectId: exportStorageObject.id,
        updatedAt: new Date("2026-01-01T00:02:00.000Z"),
      })
    )
    const failed = await Effect.runPromise(
      repository.failExportArtifactEffect({
        errorCode: "render_failed",
        errorMessage: "Renderer failed.",
        exportArtifactId: organizationExport.id,
        failedAt: new Date("2026-01-01T00:03:00.000Z"),
        organizationId: primaryOrganization.id,
        updatedAt: new Date("2026-01-01T00:03:00.000Z"),
      })
    )

    const found = await Effect.runPromise(
      repository.getExportArtifactEffect({
        exportArtifactId: primaryExport.id,
        organizationId: primaryOrganization.id,
      })
    )
    const foundByOtherOrganization = await Effect.runPromise(
      repository.getExportArtifactEffect({
        exportArtifactId: primaryExport.id,
        organizationId: otherOrganization.id,
      })
    )
    const organizationExports = await Effect.runPromise(
      repository.listExportArtifactsEffect({
        limit: 10,
        organizationId: primaryOrganization.id,
      })
    )
    const workspaceExports = await Effect.runPromise(
      repository.listExportArtifactsEffect({
        limit: 10,
        organizationId: primaryOrganization.id,
        workspaceId: primaryWorkspace.id,
      })
    )

    expect(created.id).toBe(primaryExport.id)
    expect(created.workspaceId).toBe(primaryWorkspace.id)
    expect(createdOrganizationExport.metadataJson).toEqual({
      fixture: "repository-test",
    })
    expect(completed?.status).toBe("completed")
    expect(completed?.storageObjectId).toBe(exportStorageObject.id)
    expect(completed?.checksumSha256).toBe("sha256:repo-export")
    expect(failed?.status).toBe("failed")
    expect(failed?.errorCode).toBe("render_failed")
    expect(failed?.errorMessage).toBe("Renderer failed.")
    expect(found?.id).toBe(primaryExport.id)
    expect(foundByOtherOrganization).toBeNull()
    expect(organizationExports.map((record) => record.id).sort()).toEqual(
      [primaryExport.id, organizationExport.id].sort()
    )
    expect(workspaceExports.map((record) => record.id)).toEqual([primaryExport.id])
  })

  it("enforces export artifact database checks", async () => {
    const runId = crypto.randomUUID().slice(0, 8)
    const testOrganization = buildOrganization({
      id: `org_exports_checks_${runId}`,
      slug: `exports-checks-${runId}`,
    })

    createdOrganizationIds.push(testOrganization.id)

    await dbClient.db.insert(organization).values(testOrganization)

    const error = await Effect.runPromise(
      Effect.flip(
        Effect.tryPromise({
          try: () =>
            dbClient.pool.query(
              `
                insert into export_artifact (
                  id,
                  organization_id,
                  source_resource_type,
                  source_resource_id,
                  format,
                  title,
                  file_name,
                  mime_type
                )
                values ($1, $2, $3, $4, $5, $6, $7, $8)
              `,
              [
                `export_artifact_checks_${runId}`,
                testOrganization.id,
                "evidence.claim",
                "claim_checks",
                "pdf",
                "Invalid Format",
                "invalid-format.pdf",
                "application/pdf",
              ]
            ),
          catch: (cause) => cause,
        })
      )
    )

    expect(getErrorMessage(error)).toContain("export_artifact_format_check")
  })

  it("persists retryable export storage cleanup requests", async () => {
    const runId = crypto.randomUUID().slice(0, 8)
    const testOrganization = buildOrganization({
      id: `org_exports_cleanup_${runId}`,
      slug: `exports-cleanup-${runId}`,
    })
    const exportInput = createExportArtifactInput(testOrganization.id, {
      id: `export_artifact_cleanup_${runId}`,
    })
    const exportStorageObject = buildStorageObject({
      availableAt: new Date("2026-01-01T00:01:00.000Z"),
      checksumSha256: "sha256:cleanup-export",
      contentType: "text/markdown",
      id: `obj_exports_cleanup_${runId}`,
      organizationId: testOrganization.id,
      ownerId: testOrganization.id,
      ownerType: "organization",
      purpose: "export",
      status: "available",
    })
    const cleanupRequestId = `export_storage_cleanup_${runId}`

    createdExportArtifactIds.push(exportInput.id)
    createdExportStorageCleanupRequestIds.push(cleanupRequestId)
    createdOrganizationIds.push(testOrganization.id)
    createdStorageObjectIds.push(exportStorageObject.id)

    await dbClient.db.insert(organization).values(testOrganization)
    await dbClient.db.insert(storageObject).values(exportStorageObject)
    await Effect.runPromise(repository.createExportArtifactEffect(exportInput))

    const created = await Effect.runPromise(
      repository.createExportStorageCleanupRequestEffect({
        createdAt: new Date("2026-01-01T00:02:00.000Z"),
        exportArtifactId: exportInput.id,
        id: cleanupRequestId,
        idempotencyKey: `export.storage.cleanup:completion_failed:${exportInput.id}:${exportStorageObject.id}`,
        organizationId: testOrganization.id,
        reason: "completion_failed",
        storageObjectId: exportStorageObject.id,
        updatedAt: new Date("2026-01-01T00:02:00.000Z"),
      })
    )
    const duplicate = await Effect.runPromise(
      repository.createExportStorageCleanupRequestEffect({
        createdAt: new Date("2026-01-01T00:03:00.000Z"),
        exportArtifactId: exportInput.id,
        id: `${cleanupRequestId}_duplicate`,
        idempotencyKey: created.idempotencyKey,
        organizationId: testOrganization.id,
        reason: "completion_failed",
        storageObjectId: exportStorageObject.id,
        updatedAt: new Date("2026-01-01T00:03:00.000Z"),
      })
    )
    const retryable = await Effect.runPromise(
      repository.markExportStorageCleanupRequestRetryableEffect({
        cleanupRequestId,
        errorMessage: "Blob delete failed.",
        nextAttemptAt: new Date("2026-01-01T00:04:00.000Z"),
      })
    )
    const readyBeforeRetry = await Effect.runPromise(
      repository.listReadyExportStorageCleanupRequestsEffect({
        now: new Date("2026-01-01T00:03:30.000Z"),
      })
    )
    const readyAfterRetry = await Effect.runPromise(
      repository.listReadyExportStorageCleanupRequestsEffect({
        now: new Date("2026-01-01T00:04:30.000Z"),
      })
    )
    const completed = await Effect.runPromise(
      repository.markExportStorageCleanupRequestCompletedEffect({
        cleanupRequestId,
        completedAt: new Date("2026-01-01T00:05:00.000Z"),
      })
    )
    const readyAfterCompletion = await Effect.runPromise(
      repository.listReadyExportStorageCleanupRequestsEffect({
        now: new Date("2026-01-01T00:06:00.000Z"),
      })
    )

    expect(created.id).toBe(cleanupRequestId)
    expect(duplicate.id).toBe(cleanupRequestId)
    expect(retryable?.status).toBe("retryable")
    expect(retryable?.attemptCount).toBe(1)
    expect(readyBeforeRetry.map((request) => request.id)).not.toContain(cleanupRequestId)
    expect(readyAfterRetry.map((request) => request.id)).toContain(cleanupRequestId)
    expect(completed?.status).toBe("completed")
    expect(completed?.completedAt).toEqual(new Date("2026-01-01T00:05:00.000Z"))
    expect(readyAfterCompletion.map((request) => request.id)).not.toContain(cleanupRequestId)
  })

  it("rejects workspace references outside the export organization", async () => {
    const runId = crypto.randomUUID().slice(0, 8)
    const primaryOrganization = buildOrganization({
      id: `org_exports_workspace_${runId}_primary`,
      slug: `exports-workspace-${runId}-primary`,
    })
    const otherOrganization = buildOrganization({
      id: `org_exports_workspace_${runId}_other`,
      slug: `exports-workspace-${runId}-other`,
    })
    const otherWorkspace = buildWorkspace({
      id: `workspace_exports_workspace_${runId}_other`,
      organizationId: otherOrganization.id,
      slug: `exports-workspace-${runId}-other`,
    })
    const exportInput = createExportArtifactInput(primaryOrganization.id, {
      id: `export_artifact_workspace_${runId}`,
      workspaceId: otherWorkspace.id,
    })

    createdOrganizationIds.push(primaryOrganization.id, otherOrganization.id)
    createdWorkspaceIds.push(otherWorkspace.id)

    await dbClient.db.insert(organization).values([primaryOrganization, otherOrganization])
    await dbClient.db.insert(workspace).values(otherWorkspace)

    const error = await Effect.runPromise(
      Effect.flip(repository.createExportArtifactEffect(exportInput))
    )
    const persisted = await Effect.runPromise(
      repository.getExportArtifactEffect({
        exportArtifactId: exportInput.id,
        organizationId: primaryOrganization.id,
      })
    )

    expect(error).toBeInstanceOf(ExportRepositoryError)
    if (!(error instanceof ExportRepositoryError)) {
      throw new Error("Expected workspace ownership failure to be a repository error.")
    }

    expect(getErrorMessage(error.cause)).toContain("does not belong to organization")
    expect(persisted).toBeNull()
  })

  it("keeps lifecycle transitions pending-only and tenant-scoped", async () => {
    const runId = crypto.randomUUID().slice(0, 8)
    const primaryOrganization = buildOrganization({
      id: `org_exports_transition_${runId}_primary`,
      slug: `exports-transition-${runId}-primary`,
    })
    const otherOrganization = buildOrganization({
      id: `org_exports_transition_${runId}_other`,
      slug: `exports-transition-${runId}-other`,
    })
    const primaryStorageObject = buildStorageObject({
      availableAt: new Date("2026-01-01T00:01:00.000Z"),
      checksumSha256: "sha256:primary-export",
      contentType: "text/markdown",
      id: `obj_exports_transition_${runId}_primary`,
      organizationId: primaryOrganization.id,
      ownerId: primaryOrganization.id,
      ownerType: "organization",
      purpose: "export",
      status: "available",
    })
    const pendingStorageObject = buildStorageObject({
      checksumSha256: "sha256:primary-export",
      contentType: "text/markdown",
      id: `obj_exports_transition_${runId}_pending`,
      organizationId: primaryOrganization.id,
      ownerId: primaryOrganization.id,
      ownerType: "organization",
      purpose: "export",
      status: "pending",
    })
    const documentStorageObject = buildStorageObject({
      availableAt: new Date("2026-01-01T00:01:00.000Z"),
      checksumSha256: "sha256:primary-export",
      contentType: "text/markdown",
      id: `obj_exports_transition_${runId}_document`,
      organizationId: primaryOrganization.id,
      ownerId: primaryOrganization.id,
      ownerType: "organization",
      purpose: "document",
      status: "available",
    })
    const otherStorageObject = buildStorageObject({
      availableAt: new Date("2026-01-01T00:01:00.000Z"),
      checksumSha256: "sha256:other-export",
      contentType: "text/markdown",
      id: `obj_exports_transition_${runId}_other`,
      organizationId: otherOrganization.id,
      ownerId: otherOrganization.id,
      ownerType: "organization",
      purpose: "export",
      status: "available",
    })
    const exportInput = createExportArtifactInput(primaryOrganization.id, {
      id: `export_artifact_transition_${runId}`,
    })

    createdExportArtifactIds.push(exportInput.id)
    createdOrganizationIds.push(primaryOrganization.id, otherOrganization.id)
    createdStorageObjectIds.push(
      primaryStorageObject.id,
      pendingStorageObject.id,
      documentStorageObject.id,
      otherStorageObject.id
    )

    await dbClient.db.insert(organization).values([primaryOrganization, otherOrganization])
    await dbClient.db
      .insert(storageObject)
      .values([
        primaryStorageObject,
        pendingStorageObject,
        documentStorageObject,
        otherStorageObject,
      ])
    await Effect.runPromise(repository.createExportArtifactEffect(exportInput))

    const crossOrgCompletion = await Effect.runPromise(
      repository.completeExportArtifactEffect({
        byteSize: 1024,
        checksumSha256: "sha256:other-export",
        completedAt: new Date("2026-01-01T00:02:00.000Z"),
        exportArtifactId: exportInput.id,
        organizationId: primaryOrganization.id,
        storageObjectId: otherStorageObject.id,
        updatedAt: new Date("2026-01-01T00:02:00.000Z"),
      })
    )
    const missingStorageCompletion = await Effect.runPromise(
      repository.completeExportArtifactEffect({
        byteSize: 1024,
        checksumSha256: "sha256:primary-export",
        completedAt: new Date("2026-01-01T00:02:15.000Z"),
        exportArtifactId: exportInput.id,
        organizationId: primaryOrganization.id,
        storageObjectId: `obj_exports_transition_${runId}_missing`,
        updatedAt: new Date("2026-01-01T00:02:15.000Z"),
      })
    )
    const pendingStorageCompletion = await Effect.runPromise(
      repository.completeExportArtifactEffect({
        byteSize: 1024,
        checksumSha256: "sha256:primary-export",
        completedAt: new Date("2026-01-01T00:02:30.000Z"),
        exportArtifactId: exportInput.id,
        organizationId: primaryOrganization.id,
        storageObjectId: pendingStorageObject.id,
        updatedAt: new Date("2026-01-01T00:02:30.000Z"),
      })
    )
    const documentStorageCompletion = await Effect.runPromise(
      repository.completeExportArtifactEffect({
        byteSize: 1024,
        checksumSha256: "sha256:primary-export",
        completedAt: new Date("2026-01-01T00:02:45.000Z"),
        exportArtifactId: exportInput.id,
        organizationId: primaryOrganization.id,
        storageObjectId: documentStorageObject.id,
        updatedAt: new Date("2026-01-01T00:02:45.000Z"),
      })
    )
    const byteSizeMismatchCompletion = await Effect.runPromise(
      repository.completeExportArtifactEffect({
        byteSize: 2048,
        checksumSha256: "sha256:primary-export",
        completedAt: new Date("2026-01-01T00:02:47.000Z"),
        exportArtifactId: exportInput.id,
        organizationId: primaryOrganization.id,
        storageObjectId: primaryStorageObject.id,
        updatedAt: new Date("2026-01-01T00:02:47.000Z"),
      })
    )
    const checksumMismatchCompletion = await Effect.runPromise(
      repository.completeExportArtifactEffect({
        byteSize: 1024,
        checksumSha256: "sha256:mismatch",
        completedAt: new Date("2026-01-01T00:02:50.000Z"),
        exportArtifactId: exportInput.id,
        organizationId: primaryOrganization.id,
        storageObjectId: primaryStorageObject.id,
        updatedAt: new Date("2026-01-01T00:02:50.000Z"),
      })
    )
    const pendingAfterCrossOrgStorage = await Effect.runPromise(
      repository.getExportArtifactEffect({
        exportArtifactId: exportInput.id,
        organizationId: primaryOrganization.id,
      })
    )

    const completed = await Effect.runPromise(
      repository.completeExportArtifactEffect({
        byteSize: 1024,
        checksumSha256: "sha256:primary-export",
        completedAt: new Date("2026-01-01T00:03:00.000Z"),
        exportArtifactId: exportInput.id,
        organizationId: primaryOrganization.id,
        storageObjectId: primaryStorageObject.id,
        updatedAt: new Date("2026-01-01T00:03:00.000Z"),
      })
    )
    const rejectedTerminalFail = await Effect.runPromise(
      repository.failExportArtifactEffect({
        errorMessage: "Renderer failed after completion.",
        exportArtifactId: exportInput.id,
        failedAt: new Date("2026-01-01T00:04:00.000Z"),
        organizationId: primaryOrganization.id,
        updatedAt: new Date("2026-01-01T00:04:00.000Z"),
      })
    )
    const completedAfterRejectedFail = await Effect.runPromise(
      repository.getExportArtifactEffect({
        exportArtifactId: exportInput.id,
        organizationId: primaryOrganization.id,
      })
    )

    expect(crossOrgCompletion).toBeNull()
    expect(missingStorageCompletion).toBeNull()
    expect(pendingStorageCompletion).toBeNull()
    expect(documentStorageCompletion).toBeNull()
    expect(byteSizeMismatchCompletion).toBeNull()
    expect(checksumMismatchCompletion).toBeNull()
    expect(pendingAfterCrossOrgStorage?.status).toBe("pending")
    expect(pendingAfterCrossOrgStorage?.storageObjectId).toBeNull()
    expect(completed?.status).toBe("completed")
    expect(completed?.storageObjectId).toBe(primaryStorageObject.id)
    expect(rejectedTerminalFail).toBeNull()
    expect(completedAfterRejectedFail?.status).toBe("completed")
    expect(completedAfterRejectedFail?.storageObjectId).toBe(primaryStorageObject.id)
  })
})

function createExportArtifactInput(
  organizationId: string,
  overrides: Omit<
    Partial<Parameters<ExportsRepository["createExportArtifactEffect"]>[0]>,
    "organizationId"
  > = {}
): Parameters<ExportsRepository["createExportArtifactEffect"]>[0] {
  const fallbackId = crypto.randomUUID().slice(0, 8)
  const id = overrides.id ?? `export_artifact_repo_${fallbackId}`

  return {
    fileName: "evidence-packet.md",
    format: "markdown",
    id,
    mimeType: "text/markdown",
    organizationId,
    sourceResourceId: "evidence_claim_repo",
    sourceResourceType: "evidence.claim",
    title: "Evidence Packet",
    ...overrides,
  }
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
