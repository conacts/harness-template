import type { AuditService } from "@repo/audit"
import type { Effect } from "effect"

import type { ExportRepositoryError } from "../../errors.js"
import type { ExportsRepository } from "../../repository/index.js"

type ExportsLifecycleRepositories = {
  readonly auditService: AuditService
  readonly repository: ExportsRepository
}

export type RunExportsLifecycleTransactionEffect = <A, E>(
  run: (repositories: ExportsLifecycleRepositories) => Effect.Effect<A, E>
) => Effect.Effect<A, E | ExportRepositoryError>

export type ExportsLifecycleTransactionRunnerInput = {
  readonly auditService: AuditService
  readonly resolveRepositoryEffect: () => Effect.Effect<ExportsRepository, ExportRepositoryError>
  readonly useDefaultTransaction: boolean
}

export type DirectExportsLifecycleTransactionRunnerInput = Pick<
  ExportsLifecycleTransactionRunnerInput,
  "auditService" | "resolveRepositoryEffect"
>
