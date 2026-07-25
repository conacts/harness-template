import type { AuditService } from "@repo/audit"
import type { Effect } from "effect"

import type { AgentsRepositoryError } from "../../errors.js"
import type { AgentsRepository } from "../../repository/index.js"

export type AgentsLifecycleRepository = Pick<
  AgentsRepository,
  | "createAgentApprovalRequestEffect"
  | "createAgentArtifactEffect"
  | "createAgentPermissionSnapshotEffect"
  | "createAgentProfileEffect"
  | "createAgentRunEffect"
  | "createAgentRunStepEffect"
  | "createAgentToolInvocationEffect"
  | "findAgentApprovalRequestByIdEffect"
  | "findAgentPermissionSnapshotByRunIdEffect"
  | "findAgentProfileByIdEffect"
  | "findAgentRunByIdEffect"
  | "findAgentToolInvocationByIdEffect"
  | "findAgentToolInvocationByToolCallIdEffect"
  | "findLatestAgentApprovalRequestByToolInvocationIdEffect"
  | "hasPendingAgentApprovalRequestsByRunIdEffect"
  | "updateAgentApprovalRequestStatusEffect"
  | "updateAgentRunStatusEffect"
  | "updateAgentToolInvocationStatusEffect"
>

type AgentsLifecycleRepositories = {
  readonly auditService: AuditService
  readonly repository: AgentsLifecycleRepository
}

export type RunAgentsLifecycleTransactionEffect = <A, E>(
  run: (repositories: AgentsLifecycleRepositories) => Effect.Effect<A, E>
) => Effect.Effect<A, E | AgentsRepositoryError>

type DatabaseAgentsLifecycleTransactionRunnerInput = {
  readonly mode: "database"
}

type CustomAgentsLifecycleTransactionRunnerInput = {
  readonly mode: "custom-transaction"
  readonly runLifecycleTransactionEffect: RunAgentsLifecycleTransactionEffect
}

export type DirectAgentsLifecycleTransactionRunnerInput = {
  readonly auditService: AuditService
  readonly mode: "direct"
  readonly resolveRepositoryEffect: () => Effect.Effect<AgentsRepository, AgentsRepositoryError>
}

export type AgentsLifecycleTransactionRunnerInput =
  | CustomAgentsLifecycleTransactionRunnerInput
  | DatabaseAgentsLifecycleTransactionRunnerInput
  | DirectAgentsLifecycleTransactionRunnerInput
