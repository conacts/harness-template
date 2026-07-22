import { createExportsApiService, type ExportsApiService } from "@repo/api"
import {
  createExportsService,
  type ExportSourceResourceValidator,
  type ExportsService,
} from "@repo/exports"
import type { StorageService } from "@repo/storage"

import { createApiExportSourceResourceValidator } from "./export-source-resources.js"

export type CreateApiExportsServiceOptions = {
  readonly sourceResources?: ExportSourceResourceValidator
  readonly storage?: StorageService
}

export function createApiExportsCoreService(
  options: CreateApiExportsServiceOptions = {}
): ExportsService {
  return createExportsService({
    sourceResources: options.sourceResources ?? createApiExportSourceResourceValidator(),
    storage: options.storage,
  })
}

export function createApiExportsService(
  options: CreateApiExportsServiceOptions = {}
): ExportsApiService {
  return createExportsApiService({ exports: createApiExportsCoreService(options) })
}
