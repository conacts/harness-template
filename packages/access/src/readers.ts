import { Context, Effect, Layer } from "effect"

import type { AccessReaderError } from "./errors.js"
import type {
  AccessPermissionRequirement,
  AccessResource,
  AccessTrustedActorType,
} from "./vocabulary.js"

export const accessActionKinds = ["query", "mutation", "workflow", "system"] as const

export type AccessActionKind = (typeof accessActionKinds)[number]

export const accessActionVisibilities = ["public", "internal"] as const

export type AccessActionVisibility = (typeof accessActionVisibilities)[number]

export type AccessPermissionGrant = AccessPermissionRequirement

export type AccessMembershipRecord = {
  readonly id: string
  readonly organizationId: string
  readonly permissions: readonly AccessPermissionGrant[]
  readonly role: string
  readonly userId: string
}

export type AccessWorkspaceRecord = {
  readonly id: string
  readonly name: string | null
  readonly organizationId: string
  readonly slug: string | null
}

export type AccessApiKeyScopeRecord = {
  readonly apiKeyId: string
  readonly configId: string | null
  readonly environment: string | null
  readonly organizationId: string | null
  readonly permissions: readonly AccessPermissionGrant[]
  readonly workspaceId: string | null
}

export type AccessAgentPermissionSnapshotRecord = {
  readonly allowedActionIds: readonly string[]
  readonly agentRunId: string
  readonly id: string
  readonly organizationId: string
  readonly permissions: readonly AccessPermissionGrant[]
  readonly workspaceId: string | null
}

export type AccessResourceOwnershipRecord = AccessResource & {
  readonly id: string
  readonly organizationId: string
}

export type AccessActionToolMetadata = {
  readonly id: string
  readonly toolName: string
}

export type AccessActionMetadataRecord = {
  readonly id: string
  readonly kind: AccessActionKind
  readonly owner: string
  readonly requiredPermissions: readonly AccessPermissionRequirement[]
  readonly tool: AccessActionToolMetadata | null
  readonly trustedActorTypes: readonly AccessTrustedActorType[]
  readonly visibility: AccessActionVisibility
}

export type FindAccessMembershipInput = {
  readonly organizationId: string
  readonly userId: string
}

export type FindAccessWorkspaceInput = {
  readonly organizationId: string
  readonly workspaceId: string
}

export type GetAccessApiKeyScopeInput = {
  readonly apiKeyId: string
  readonly organizationId: string
}

export type FindAccessAgentPermissionSnapshotInput = {
  readonly agentRunId: string
  readonly organizationId: string
}

export type FindAccessResourceInput = {
  readonly organizationId: string
  readonly resourceId: string
  readonly resourceType: string
}

export type GetAccessActionMetadataInput = {
  readonly actionId: string
}

export type AccessMembershipsReader = {
  readonly findMembershipEffect: (
    input: FindAccessMembershipInput
  ) => Effect.Effect<AccessMembershipRecord | null, AccessReaderError>
}

export type AccessWorkspacesReader = {
  readonly findWorkspaceEffect: (
    input: FindAccessWorkspaceInput
  ) => Effect.Effect<AccessWorkspaceRecord | null, AccessReaderError>
}

export type AccessApiKeyScopesReader = {
  readonly getApiKeyScopeEffect: (
    input: GetAccessApiKeyScopeInput
  ) => Effect.Effect<AccessApiKeyScopeRecord | null, AccessReaderError>
}

export type AccessAgentPermissionSnapshotsReader = {
  readonly findAgentPermissionSnapshotEffect: (
    input: FindAccessAgentPermissionSnapshotInput
  ) => Effect.Effect<AccessAgentPermissionSnapshotRecord | null, AccessReaderError>
}

export type AccessResourcesReader = {
  readonly findResourceEffect: (
    input: FindAccessResourceInput
  ) => Effect.Effect<AccessResourceOwnershipRecord | null, AccessReaderError>
}

export type AccessActionMetadataReader = {
  readonly getActionMetadataEffect: (
    input: GetAccessActionMetadataInput
  ) => Effect.Effect<AccessActionMetadataRecord | null, AccessReaderError>
}

export type AccessReaders = {
  readonly actions: AccessActionMetadataReader
  readonly agentPermissionSnapshots: AccessAgentPermissionSnapshotsReader
  readonly apiKeyScopes: AccessApiKeyScopesReader
  readonly memberships: AccessMembershipsReader
  readonly resources: AccessResourcesReader
  readonly workspaces: AccessWorkspacesReader
}

export class AccessMembershipsReaderService extends Context.Service<
  AccessMembershipsReaderService,
  AccessMembershipsReader
>()("access.readers.memberships") {}

export class AccessWorkspacesReaderService extends Context.Service<
  AccessWorkspacesReaderService,
  AccessWorkspacesReader
>()("access.readers.workspaces") {}

export class AccessApiKeyScopesReaderService extends Context.Service<
  AccessApiKeyScopesReaderService,
  AccessApiKeyScopesReader
>()("access.readers.apiKeyScopes") {}

export class AccessAgentPermissionSnapshotsReaderService extends Context.Service<
  AccessAgentPermissionSnapshotsReaderService,
  AccessAgentPermissionSnapshotsReader
>()("access.readers.agentPermissionSnapshots") {}

export class AccessResourcesReaderService extends Context.Service<
  AccessResourcesReaderService,
  AccessResourcesReader
>()("access.readers.resources") {}

export class AccessActionMetadataReaderService extends Context.Service<
  AccessActionMetadataReaderService,
  AccessActionMetadataReader
>()("access.readers.actions") {}

export function createAccessReadersLayer(readers: AccessReaders) {
  return Layer.mergeAll(
    Layer.succeed(AccessActionMetadataReaderService)(readers.actions),
    Layer.succeed(AccessAgentPermissionSnapshotsReaderService)(readers.agentPermissionSnapshots),
    Layer.succeed(AccessApiKeyScopesReaderService)(readers.apiKeyScopes),
    Layer.succeed(AccessMembershipsReaderService)(readers.memberships),
    Layer.succeed(AccessResourcesReaderService)(readers.resources),
    Layer.succeed(AccessWorkspacesReaderService)(readers.workspaces)
  )
}

export const accessReadersEffect = Effect.gen(function* () {
  const actions = yield* AccessActionMetadataReaderService
  const agentPermissionSnapshots = yield* AccessAgentPermissionSnapshotsReaderService
  const apiKeyScopes = yield* AccessApiKeyScopesReaderService
  const memberships = yield* AccessMembershipsReaderService
  const resources = yield* AccessResourcesReaderService
  const workspaces = yield* AccessWorkspacesReaderService

  return {
    actions,
    agentPermissionSnapshots,
    apiKeyScopes,
    memberships,
    resources,
    workspaces,
  } satisfies AccessReaders
})
