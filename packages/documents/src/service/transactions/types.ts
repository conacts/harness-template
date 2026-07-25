import type { AuditService } from "@repo/audit"
import type { Effect } from "effect"

import type { DocumentsRepositoryError } from "../../errors.js"
import type { DocumentsRepository } from "../../repository.js"

type DocumentsLifecycleRepositories = {
  readonly auditService: AuditService
  readonly repository: DocumentsRepository
}

export type RunDocumentsLifecycleTransactionEffect = <A, E>(
  run: (repositories: DocumentsLifecycleRepositories) => Effect.Effect<A, E>
) => Effect.Effect<A, E | DocumentsRepositoryError>

type DatabaseDocumentsLifecycleTransactionRunnerInput = {
  readonly mode: "database"
}

type CustomDocumentsLifecycleTransactionRunnerInput = {
  readonly mode: "custom-transaction"
  readonly runLifecycleTransactionEffect: RunDocumentsLifecycleTransactionEffect
}

export type DirectDocumentsLifecycleTransactionRunnerInput = {
  readonly auditService: AuditService
  readonly mode: "direct"
  readonly resolveRepositoryEffect: () => Effect.Effect<
    DocumentsRepository,
    DocumentsRepositoryError
  >
}

export type DocumentsLifecycleTransactionRunnerInput =
  | CustomDocumentsLifecycleTransactionRunnerInput
  | DatabaseDocumentsLifecycleTransactionRunnerInput
  | DirectDocumentsLifecycleTransactionRunnerInput
