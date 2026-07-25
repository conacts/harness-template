import type { AuditService } from "@repo/audit"
import type { Effect } from "effect"

import type { ConnectorsRepositoryError } from "../../errors.js"
import type { ConnectorsRepository } from "../../repository/index.js"

type ConnectorLifecycleRepositories = {
  readonly auditService: AuditService
  readonly repository: ConnectorsRepository
}

export type RunConnectorLifecycleTransactionEffect = <A, E>(
  run: (repositories: ConnectorLifecycleRepositories) => Effect.Effect<A, E>
) => Effect.Effect<A, E | ConnectorsRepositoryError>

type DatabaseConnectorLifecycleTransactionRunnerInput = {
  readonly mode: "database"
}

type CustomConnectorLifecycleTransactionRunnerInput = {
  readonly mode: "custom-transaction"
  readonly runLifecycleTransactionEffect: RunConnectorLifecycleTransactionEffect
}

export type DirectConnectorLifecycleTransactionRunnerInput = {
  readonly auditService: AuditService
  readonly mode: "direct"
  readonly resolveRepositoryEffect: () => Effect.Effect<
    ConnectorsRepository,
    ConnectorsRepositoryError
  >
}

export type ConnectorLifecycleTransactionRunnerInput =
  | CustomConnectorLifecycleTransactionRunnerInput
  | DatabaseConnectorLifecycleTransactionRunnerInput
  | DirectConnectorLifecycleTransactionRunnerInput
