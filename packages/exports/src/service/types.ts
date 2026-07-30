import type { AuditService } from "@repo/audit"
import type { AccessActorInput, AccessPermissionGrant } from "@repo/access"
import type { StorageProviderError, StorageService } from "@repo/storage/core"
import type { Effect } from "effect"

import type { ExportAuditContext } from "../audit/index.js"
import type { ExportsServiceError } from "../errors.js"
import type { ExportArtifactFormat } from "../exports.js"
import type { ExportRenderer } from "../renderers/index.js"
import type {
  ExportArtifactMetadata,
  ExportArtifactRecord,
  ExportsRepository,
} from "../repository/index.js"
import type { ExportSourceResourceValidator } from "./source-resources.js"
import type { RunExportsLifecycleTransactionEffect } from "./transactions/types.js"

export type { RunExportsLifecycleTransactionEffect } from "./transactions/types.js"

export type ExportsHealth = {
  readonly ok: true
  readonly packageName: string
}

export type ExportSourceResourceInput = {
  readonly id: string
  readonly type: string
}

export type ExportAccessAuthorizationInput = {
  readonly actor: AccessActorInput
  readonly allowedActionIds?: readonly string[]
  readonly permissionGrants?: readonly AccessPermissionGrant[]
}

export type CreateExportInput = {
  readonly authorization: ExportAccessAuthorizationInput
  readonly createdByUserId?: string | null
  readonly fileName?: string
  readonly format: ExportArtifactFormat
  readonly metadataJson?: ExportArtifactMetadata | null
  readonly organizationId: string
  readonly sourceResource: ExportSourceResourceInput
  readonly title: string
  readonly workspaceId?: string | null
} & ExportAuditContext

export type CompleteExportInput = {
  readonly authorization: ExportAccessAuthorizationInput
  readonly byteSize: number
  readonly checksumSha256: string
  readonly completedAt?: Date
  readonly exportArtifactId: string
  readonly organizationId: string
  readonly storageObjectId: string
} & ExportAuditContext

export type FailExportInput = {
  readonly authorization: ExportAccessAuthorizationInput
  readonly errorCode?: string | null
  readonly errorMessage: string
  readonly exportArtifactId: string
  readonly failedAt?: Date
  readonly organizationId: string
} & ExportAuditContext

export type RenderAndStoreExportInput<TInput> = Omit<CreateExportInput, "format"> & {
  readonly renderer: ExportRenderer<TInput>
  readonly rendererInput: TInput
}

export type GetExportInput = {
  readonly authorization: ExportAccessAuthorizationInput
  readonly exportArtifactId: string
  readonly organizationId: string
}

export type ListExportsInput = {
  readonly authorization: ExportAccessAuthorizationInput
  readonly limit?: number
  readonly organizationId: string
  readonly workspaceId?: string | null
}

export type ExportsServiceEffect<T> = Effect.Effect<T, ExportsServiceError>

export type ExportsService = {
  readonly checkHealthEffect: () => ExportsServiceEffect<ExportsHealth>
  readonly completeExportEffect: (
    input: CompleteExportInput
  ) => ExportsServiceEffect<ExportArtifactRecord>
  readonly createExportEffect: (
    input: CreateExportInput
  ) => ExportsServiceEffect<ExportArtifactRecord>
  readonly failExportEffect: (input: FailExportInput) => ExportsServiceEffect<ExportArtifactRecord>
  readonly getExportEffect: (input: GetExportInput) => ExportsServiceEffect<ExportArtifactRecord>
  readonly listExportsEffect: (
    input: ListExportsInput
  ) => ExportsServiceEffect<readonly ExportArtifactRecord[]>
  readonly renderAndStoreExportEffect: <TInput>(
    input: RenderAndStoreExportInput<TInput>
  ) => ExportsServiceEffect<ExportArtifactRecord>
}

export type ExportsPersistenceMode = "custom-transaction" | "database" | "direct"

export type ExportsRepositoryResolver = () => ExportsRepository | Promise<ExportsRepository>

type CreateExportsServiceCommonOptions<ProviderError> = {
  readonly createId?: () => string
  readonly createStorageCleanupRequestId?: () => string
  readonly now?: () => Date
  readonly packageName?: string
  readonly sourceResources?: ExportSourceResourceValidator
  readonly storage?: StorageService<ProviderError>
}

type CreateDatabaseExportsServiceOptions = {
  readonly audit?: never
  readonly getRepository?: never
  readonly persistenceMode?: "database"
  readonly runLifecycleTransactionEffect?: never
}

type CreateDirectExportsServiceOptions = {
  readonly audit?: AuditService
  readonly getRepository?: ExportsRepositoryResolver
  readonly persistenceMode: "direct"
  readonly runLifecycleTransactionEffect?: never
}

type CreateCustomTransactionExportsServiceOptions = {
  readonly audit?: never
  readonly getRepository: ExportsRepositoryResolver
  readonly persistenceMode: "custom-transaction"
  readonly runLifecycleTransactionEffect: RunExportsLifecycleTransactionEffect
}

export type CreateExportsServiceOptions<ProviderError = StorageProviderError> =
  CreateExportsServiceCommonOptions<ProviderError> &
    (
      | CreateCustomTransactionExportsServiceOptions
      | CreateDatabaseExportsServiceOptions
      | CreateDirectExportsServiceOptions
    )
