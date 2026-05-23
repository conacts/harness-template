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

export type DocumentsLifecycleTransactionRunnerInput = {
  readonly auditService: AuditService
  readonly resolveRepositoryEffect: () => Effect.Effect<
    DocumentsRepository,
    DocumentsRepositoryError
  >
  readonly useDefaultTransaction: boolean
}

export type DirectDocumentsLifecycleTransactionRunnerInput = Pick<
  DocumentsLifecycleTransactionRunnerInput,
  "auditService" | "resolveRepositoryEffect"
>
