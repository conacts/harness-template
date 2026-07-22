import type { ApiActorContext } from "@repo/auth"
import type { ExportsService } from "@repo/exports"
import type { StorageService } from "@repo/storage"
import type { Effect } from "effect"

import type { ExportsApiServiceError } from "../errors.js"
import type { ApiExportSourceResourceOwnerServices } from "../source-resources.js"
import type {
  CompleteExportRequest,
  CreateExportRequest,
  ExportArtifactResponse,
  ExportListQuery,
  ExportListResponse,
  ExportOrganizationQuery,
  FailExportRequest,
} from "../schemas.js"

export type ExportsApiServiceEffect<T> = Effect.Effect<T, ExportsApiServiceError>

type ExportArtifactIdInput = {
  readonly exportArtifactId: string
}

export type CompleteExportOperationInput = ExportArtifactIdInput & {
  readonly values: CompleteExportRequest
}

export type FailExportOperationInput = ExportArtifactIdInput & {
  readonly values: FailExportRequest
}

export type GetExportOperationInput = ExportArtifactIdInput & {
  readonly query: ExportOrganizationQuery
}

export type ExportsApiService = {
  readonly completeExportEffect: (
    actor: ApiActorContext,
    input: CompleteExportOperationInput
  ) => ExportsApiServiceEffect<ExportArtifactResponse>
  readonly createExportEffect: (
    actor: ApiActorContext,
    input: CreateExportRequest
  ) => ExportsApiServiceEffect<ExportArtifactResponse>
  readonly failExportEffect: (
    actor: ApiActorContext,
    input: FailExportOperationInput
  ) => ExportsApiServiceEffect<ExportArtifactResponse>
  readonly getExportEffect: (
    actor: ApiActorContext,
    input: GetExportOperationInput
  ) => ExportsApiServiceEffect<ExportArtifactResponse>
  readonly listExportsEffect: (
    actor: ApiActorContext,
    query: ExportListQuery
  ) => ExportsApiServiceEffect<ExportListResponse>
}

export type CreateExportsApiServiceOptions = {
  readonly exports?: ExportsService
  readonly sourceResourceOwners?: Partial<ApiExportSourceResourceOwnerServices>
  readonly storage?: StorageService
}
