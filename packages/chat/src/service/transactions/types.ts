import type { AuditService } from "@repo/audit"
import type { Effect } from "effect"

import type { ChatRepositoryError } from "../../errors.js"
import type { ChatRepository } from "../../repository/index.js"

type ChatLifecycleRepositories = {
  readonly auditService: AuditService
  readonly repository: ChatRepository
}

export type RunChatLifecycleTransactionEffect = <A, E>(
  run: (repositories: ChatLifecycleRepositories) => Effect.Effect<A, E>
) => Effect.Effect<A, E | ChatRepositoryError>

export type ChatLifecycleTransactionRunnerInput = {
  readonly auditService: AuditService
  readonly resolveRepositoryEffect: () => Effect.Effect<ChatRepository, ChatRepositoryError>
  readonly useDefaultTransaction: boolean
}

export type DirectChatLifecycleTransactionRunnerInput = Pick<
  ChatLifecycleTransactionRunnerInput,
  "auditService" | "resolveRepositoryEffect"
>
