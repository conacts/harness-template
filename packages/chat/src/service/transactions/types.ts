import type { AuditService } from "@repo/audit"
import type { Effect } from "effect"

import type { ChatRepositoryError } from "../../errors.js"
import type { ChatRepository } from "../../repository/types.js"

type ChatLifecycleRepository = Pick<
  ChatRepository,
  | "addChatParticipantEffect"
  | "archiveChatEffect"
  | "cancelChatStreamEffect"
  | "completeChatStreamEffect"
  | "createChatEffect"
  | "failChatStreamEffect"
  | "getChatEffect"
  | "getChatMessageEffect"
  | "getChatStreamEffect"
  | "postChatMessageEffect"
  | "recordChatMessageCitationEffect"
  | "startChatStreamEffect"
>

type ChatLifecycleRepositories = {
  readonly auditService: AuditService
  readonly repository: ChatLifecycleRepository
}

export type RunChatLifecycleTransactionEffect = <A, E>(
  run: (repositories: ChatLifecycleRepositories) => Effect.Effect<A, E>
) => Effect.Effect<A, E | ChatRepositoryError>

type DatabaseChatLifecycleTransactionRunnerInput = {
  readonly mode: "database"
}

type CustomChatLifecycleTransactionRunnerInput = {
  readonly mode: "custom-transaction"
  readonly runLifecycleTransactionEffect: RunChatLifecycleTransactionEffect
}

export type DirectChatLifecycleTransactionRunnerInput = {
  readonly auditService: AuditService
  readonly mode: "direct"
  readonly resolveRepositoryEffect: () => Effect.Effect<ChatRepository, ChatRepositoryError>
}

export type ChatLifecycleTransactionRunnerInput =
  | CustomChatLifecycleTransactionRunnerInput
  | DatabaseChatLifecycleTransactionRunnerInput
  | DirectChatLifecycleTransactionRunnerInput
