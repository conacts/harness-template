import { Effect } from "effect"

import type {
  AccessActionMetadataRecord,
  AccessAgentPermissionSnapshotRecord,
  AccessApiKeyScopeRecord,
  AccessMembershipRecord,
  AccessReaders,
  AccessResourceOwnershipRecord,
  AccessWorkspaceRecord,
  FindAccessAgentPermissionSnapshotInput,
  FindAccessMembershipInput,
  FindAccessResourceInput,
  FindAccessWorkspaceInput,
  GetAccessActionMetadataInput,
  GetAccessApiKeyScopeInput,
} from "../readers.js"
import { createAccessReadersLayer } from "../readers.js"

export type CreateMemoryAccessReadersOptions = {
  readonly actions?: readonly AccessActionMetadataRecord[]
  readonly agentPermissionSnapshots?: readonly AccessAgentPermissionSnapshotRecord[]
  readonly apiKeyScopes?: readonly AccessApiKeyScopeRecord[]
  readonly memberships?: readonly AccessMembershipRecord[]
  readonly resources?: readonly AccessResourceOwnershipRecord[]
  readonly workspaces?: readonly AccessWorkspaceRecord[]
}

export type MemoryAccessReaderCalls = {
  readonly findAgentPermissionSnapshot: FindAccessAgentPermissionSnapshotInput[]
  readonly findMembership: FindAccessMembershipInput[]
  readonly findResource: FindAccessResourceInput[]
  readonly findWorkspace: FindAccessWorkspaceInput[]
  readonly getActionMetadata: GetAccessActionMetadataInput[]
  readonly getApiKeyScope: GetAccessApiKeyScopeInput[]
}

export type MemoryAccessReaders = {
  readonly calls: MemoryAccessReaderCalls
  readonly layer: ReturnType<typeof createAccessReadersLayer>
  readonly readers: AccessReaders
  readonly records: () => {
    readonly actions: readonly AccessActionMetadataRecord[]
    readonly agentPermissionSnapshots: readonly AccessAgentPermissionSnapshotRecord[]
    readonly apiKeyScopes: readonly AccessApiKeyScopeRecord[]
    readonly memberships: readonly AccessMembershipRecord[]
    readonly resources: readonly AccessResourceOwnershipRecord[]
    readonly workspaces: readonly AccessWorkspaceRecord[]
  }
}

type MutableMemoryAccessReadersOptions = {
  actions: AccessActionMetadataRecord[]
  agentPermissionSnapshots: AccessAgentPermissionSnapshotRecord[]
  apiKeyScopes: AccessApiKeyScopeRecord[]
  memberships: AccessMembershipRecord[]
  resources: AccessResourceOwnershipRecord[]
  workspaces: AccessWorkspaceRecord[]
}

export function createMemoryAccessReaders(
  options: CreateMemoryAccessReadersOptions = {}
): MemoryAccessReaders {
  const actions = [...(options.actions ?? [])]
  const agentPermissionSnapshots = [...(options.agentPermissionSnapshots ?? [])]
  const apiKeyScopes = [...(options.apiKeyScopes ?? [])]
  const memberships = [...(options.memberships ?? [])]
  const resources = [...(options.resources ?? [])]
  const workspaces = [...(options.workspaces ?? [])]
  const calls: MemoryAccessReaderCalls = {
    findAgentPermissionSnapshot: [],
    findMembership: [],
    findResource: [],
    findWorkspace: [],
    getActionMetadata: [],
    getApiKeyScope: [],
  }
  const readers: AccessReaders = {
    actions: {
      getActionMetadataEffect: (input) =>
        Effect.sync(() => {
          calls.getActionMetadata.push(input)

          return actions.find((action) => action.id === input.actionId) ?? null
        }),
    },
    agentPermissionSnapshots: {
      findAgentPermissionSnapshotEffect: (input) =>
        Effect.sync(() => {
          calls.findAgentPermissionSnapshot.push(input)

          return (
            agentPermissionSnapshots.find(
              (snapshot) =>
                snapshot.agentRunId === input.agentRunId &&
                snapshot.organizationId === input.organizationId
            ) ?? null
          )
        }),
    },
    apiKeyScopes: {
      getApiKeyScopeEffect: (input) =>
        Effect.sync(() => {
          calls.getApiKeyScope.push(input)

          return (
            apiKeyScopes.find(
              (scope) =>
                scope.apiKeyId === input.apiKeyId && scope.organizationId === input.organizationId
            ) ?? null
          )
        }),
    },
    memberships: {
      findMembershipEffect: (input) =>
        Effect.sync(() => {
          calls.findMembership.push(input)

          return (
            memberships.find(
              (membership) =>
                membership.organizationId === input.organizationId &&
                membership.userId === input.userId
            ) ?? null
          )
        }),
    },
    resources: {
      findResourceEffect: (input) =>
        Effect.sync(() => {
          calls.findResource.push(input)

          return (
            resources.find(
              (resource) =>
                resource.id === input.resourceId &&
                resource.organizationId === input.organizationId &&
                resource.type === input.resourceType
            ) ?? null
          )
        }),
    },
    workspaces: {
      findWorkspaceEffect: (input) =>
        Effect.sync(() => {
          calls.findWorkspace.push(input)

          return (
            workspaces.find(
              (workspace) =>
                workspace.id === input.workspaceId &&
                workspace.organizationId === input.organizationId
            ) ?? null
          )
        }),
    },
  }

  return {
    calls,
    layer: createAccessReadersLayer(readers),
    readers,
    records: () => ({
      actions: [...actions],
      agentPermissionSnapshots: [...agentPermissionSnapshots],
      apiKeyScopes: [...apiKeyScopes],
      memberships: [...memberships],
      resources: [...resources],
      workspaces: [...workspaces],
    }),
  }
}

export class MemoryAccessReadersBuilder {
  readonly #options: MutableMemoryAccessReadersOptions = {
    actions: [],
    agentPermissionSnapshots: [],
    apiKeyScopes: [],
    memberships: [],
    resources: [],
    workspaces: [],
  }

  withAction(record: AccessActionMetadataRecord): this {
    this.#options.actions = [...this.#options.actions, record]
    return this
  }

  withAgentPermissionSnapshot(record: AccessAgentPermissionSnapshotRecord): this {
    this.#options.agentPermissionSnapshots = [...this.#options.agentPermissionSnapshots, record]
    return this
  }

  withApiKeyScope(record: AccessApiKeyScopeRecord): this {
    this.#options.apiKeyScopes = [...this.#options.apiKeyScopes, record]
    return this
  }

  withMembership(record: AccessMembershipRecord): this {
    this.#options.memberships = [...this.#options.memberships, record]
    return this
  }

  withResource(record: AccessResourceOwnershipRecord): this {
    this.#options.resources = [...this.#options.resources, record]
    return this
  }

  withWorkspace(record: AccessWorkspaceRecord): this {
    this.#options.workspaces = [...this.#options.workspaces, record]
    return this
  }

  build(): MemoryAccessReaders {
    return createMemoryAccessReaders(this.#options)
  }
}

export function memoryAccessReadersBuilder(): MemoryAccessReadersBuilder {
  return new MemoryAccessReadersBuilder()
}
