import type { AuditService } from "@repo/audit"
import type { Effect } from "effect"

import type { ExportRepositoryError } from "../../errors.js"
import type { ExportsRepository } from "../../repository/index.js"

type ExportsLifecycleRepository = Pick<
  ExportsRepository,
  | "completeExportArtifactEffect"
  | "createExportArtifactEffect"
  | "exportWorkspaceBelongsToOrganizationEffect"
  | "failExportArtifactEffect"
  | "getExportArtifactEffect"
>

type ExportsLifecycleRepositories = {
  readonly auditService: AuditService
  readonly repository: ExportsLifecycleRepository
}

export type RunExportsLifecycleTransactionEffect = <A, E>(
  run: (repositories: ExportsLifecycleRepositories) => Effect.Effect<A, E>
) => Effect.Effect<A, E | ExportRepositoryError>

type DatabaseExportsLifecycleTransactionRunnerInput = {
  readonly mode: "database"
}

type CustomExportsLifecycleTransactionRunnerInput = {
  readonly mode: "custom-transaction"
  readonly runLifecycleTransactionEffect: RunExportsLifecycleTransactionEffect
}

export type DirectExportsLifecycleTransactionRunnerInput = {
  readonly auditService: AuditService
  readonly mode: "direct"
  readonly resolveRepositoryEffect: () => Effect.Effect<ExportsRepository, ExportRepositoryError>
}

export type ExportsLifecycleTransactionRunnerInput =
  | CustomExportsLifecycleTransactionRunnerInput
  | DatabaseExportsLifecycleTransactionRunnerInput
  | DirectExportsLifecycleTransactionRunnerInput
