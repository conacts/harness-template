import { createExportsService } from "@repo/exports"

import {
  completeExportEffect,
  createExportEffect,
  failExportEffect,
  getExportEffect,
  listExportsEffect,
} from "./service/operations.js"
import type { CreateExportsApiServiceOptions, ExportsApiService } from "./service/types.js"
import { createApiExportSourceResourceValidator } from "./source-resources.js"

export type {
  CreateExportsApiServiceOptions,
  ExportsApiService,
  ExportsApiServiceEffect,
} from "./service/types.js"

export function createExportsApiService(
  options: CreateExportsApiServiceOptions = {}
): ExportsApiService {
  const exportsService =
    options.exports ??
    createExportsService({
      sourceResources: createApiExportSourceResourceValidator(options.sourceResourceOwners),
      storage: options.storage,
    })

  return {
    completeExportEffect: (actor, input) => completeExportEffect(exportsService, actor, input),
    createExportEffect: (actor, input) => createExportEffect(exportsService, actor, input),
    failExportEffect: (actor, input) => failExportEffect(exportsService, actor, input),
    getExportEffect: (actor, input) => getExportEffect(exportsService, actor, input),
    listExportsEffect: (actor, query) => listExportsEffect(exportsService, actor, query),
  }
}
