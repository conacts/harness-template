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

export type ConnectorLifecycleTransactionRunnerInput = {
  readonly auditService: AuditService
  readonly resolveRepositoryEffect: () => Effect.Effect<
    ConnectorsRepository,
    ConnectorsRepositoryError
  >
  readonly useDefaultTransaction: boolean
}

export type DirectConnectorLifecycleTransactionRunnerInput = Pick<
  ConnectorLifecycleTransactionRunnerInput,
  "auditService" | "resolveRepositoryEffect"
>
