import type { StorageProviderError } from "@repo/storage/core"

import { createCheckHealthEffect, createDocumentsServiceDependencies } from "./dependencies.js"
import { createDocumentOperations } from "./documents.js"
import { createParseRunOperations } from "./parse-runs.js"
import type { CreateDocumentsServiceOptions, DocumentsService } from "./types.js"
import { createDocumentVersionOperations } from "./versions.js"

export function createDocumentsService<ProviderError = StorageProviderError>(
  options: CreateDocumentsServiceOptions<ProviderError> = {}
): DocumentsService {
  const dependencies = createDocumentsServiceDependencies(options)

  return {
    ...createDocumentOperations(dependencies),
    ...createDocumentVersionOperations(dependencies),
    ...createParseRunOperations(dependencies),
    checkHealthEffect: createCheckHealthEffect(dependencies),
  }
}
