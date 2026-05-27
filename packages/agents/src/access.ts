import {
  actionDefinitionToAccessActionMetadata,
  createAccessReadersLayer,
  AccessReaderError,
  requireAuthorizedEffect,
  type AccessActionMetadataRecord,
  type AccessAgentPermissionSnapshotRecord,
  type AccessApiKeyScopeRecord,
  type AccessMembershipRecord,
  type AccessPermissionGrant,
  type AccessPermissionRequirement,
  type AccessReaders,
} from "@repo/access"
import { Effect } from "effect"

import { agentActionManifest } from "./actions.js"
import {
  type AgentAccessAuthorizationInput,
  agentApprovalRequestResourceType,
  agentArtifactResourceType,
  agentProfileResourceType,
  agentRunResourceType,
  agentRunStepResourceType,
  agentToolInvocationResourceType,
  type AgentOrganizationContext,
} from "./agents.js"
import { AgentsInputError } from "./errors.js"
import type { AgentsRepository } from "./repository.js"

export type AgentActionId =
  | "agents.approval.request"
  | "agents.approval.resolve"
  | "agents.artifact.record"
  | "agents.profile.create"
  | "agents.run.cancel"
  | "agents.run.complete"
  | "agents.run.fail"
  | "agents.run.get"
  | "agents.run.start"
  | "agents.run.step.record"
  | "agents.runs.list"
  | "agents.tool.approval.request"
  | "agents.tool.invoke"

export type AgentAccessResourceType =
  | typeof agentApprovalRequestResourceType
  | typeof agentArtifactResourceType
  | typeof agentProfileResourceType
  | typeof agentRunResourceType
  | typeof agentRunStepResourceType
  | typeof agentToolInvocationResourceType
  | "agent_tool"

export type AgentAccessResourceInput = {
  readonly id?: string | null
  readonly organizationId: string
  readonly type: AgentAccessResourceType
  readonly workspaceId?: string | null
}

type RequireAgentActionAccessInput = {
  readonly actionId: AgentActionId
  readonly context: AgentOrganizationContext
  readonly repository: AgentsRepository
  readonly resource: AgentAccessResourceInput
  readonly workspaceId?: string | null
}

type RequireAgentPermissionDelegationInput = {
  readonly context: AgentOrganizationContext
  readonly repository: AgentsRepository
  readonly requirements: readonly AccessPermissionRequirement[]
  readonly workspaceId?: string | null
}

const agentActionMetadata = agentActionManifest.map(actionDefinitionToAccessActionMetadata)

export const requireAgentActionAccessEffect = Effect.fn("agents.service.requireActionAccess")(
  function* (input: RequireAgentActionAccessInput) {
    const readers = createAgentsAccessReaders(input.context.authorization, input.repository)

    return yield* requireAuthorizedEffect({
      actionId: input.actionId,
      actor: input.context.authorization.actor,
      organizationId: input.context.organizationId,
      resource: {
        id: input.resource.id ?? null,
        organizationId: input.resource.organizationId,
        type: input.resource.type,
        workspaceId: input.resource.workspaceId ?? null,
      },
      workspaceId: input.workspaceId ?? input.resource.workspaceId ?? null,
    }).pipe(Effect.provide(createAccessReadersLayer(readers)))
  }
)

export const requireAgentPermissionDelegationEffect = Effect.fn(
  "agents.service.requirePermissionDelegation"
)(function* (input: RequireAgentPermissionDelegationInput) {
  if (input.requirements.length === 0) {
    return
  }

  const readers = createAgentsAccessReaders(input.context.authorization, input.repository)

  return yield* requireAuthorizedEffect({
    actor: input.context.authorization.actor,
    organizationId: input.context.organizationId,
    requiredPermissions: input.requirements,
    resource: {
      id: null,
      organizationId: input.context.organizationId,
      type: agentRunResourceType,
      workspaceId: input.workspaceId ?? input.context.workspaceId ?? null,
    },
    workspaceId: input.workspaceId ?? input.context.workspaceId ?? null,
  }).pipe(Effect.provide(createAccessReadersLayer(readers)))
})

export function agentRunAccessResource(input: {
  readonly id?: string | null
  readonly organizationId: string
  readonly workspaceId?: string | null
}): AgentAccessResourceInput {
  return {
    id: input.id ?? null,
    organizationId: input.organizationId,
    type: agentRunResourceType,
    workspaceId: input.workspaceId ?? null,
  }
}

export function agentProfileAccessResource(input: {
  readonly id?: string | null
  readonly organizationId: string
  readonly workspaceId?: string | null
}): AgentAccessResourceInput {
  return {
    id: input.id ?? null,
    organizationId: input.organizationId,
    type: agentProfileResourceType,
    workspaceId: input.workspaceId ?? null,
  }
}

export function agentApprovalAccessResource(input: {
  readonly id?: string | null
  readonly organizationId: string
  readonly workspaceId?: string | null
}): AgentAccessResourceInput {
  return {
    id: input.id ?? null,
    organizationId: input.organizationId,
    type: agentApprovalRequestResourceType,
    workspaceId: input.workspaceId ?? null,
  }
}

export function agentArtifactAccessResource(input: {
  readonly id?: string | null
  readonly organizationId: string
  readonly workspaceId?: string | null
}): AgentAccessResourceInput {
  return {
    id: input.id ?? null,
    organizationId: input.organizationId,
    type: agentArtifactResourceType,
    workspaceId: input.workspaceId ?? null,
  }
}

export function agentRunStepAccessResource(input: {
  readonly id?: string | null
  readonly organizationId: string
  readonly workspaceId?: string | null
}): AgentAccessResourceInput {
  return {
    id: input.id ?? null,
    organizationId: input.organizationId,
    type: agentRunStepResourceType,
    workspaceId: input.workspaceId ?? null,
  }
}

export function agentToolAccessResource(input: {
  readonly organizationId: string
  readonly workspaceId?: string | null
}): AgentAccessResourceInput {
  return {
    organizationId: input.organizationId,
    type: "agent_tool",
    workspaceId: input.workspaceId ?? null,
  }
}

export const permissionKeysToAccessRequirementsEffect = Effect.fn(
  "agents.service.permissionKeysToAccessRequirements"
)(function* (permissionKeys: readonly string[]) {
  const requirements = new Map<string, Set<string>>()

  for (const permissionKey of permissionKeys) {
    const separatorIndex = permissionKey.indexOf(":")

    if (separatorIndex <= 0 || separatorIndex === permissionKey.length - 1) {
      return yield* Effect.fail(
        new AgentsInputError({
          field: "permissions",
          message: `Delegated permission must use resource:permission format: ${permissionKey}.`,
        })
      )
    }

    const resource = permissionKey.slice(0, separatorIndex)
    const permission = permissionKey.slice(separatorIndex + 1)
    const permissions = requirements.get(resource) ?? new Set<string>()

    permissions.add(permission)
    requirements.set(resource, permissions)
  }

  return [...requirements.entries()]
    .map(([resource, permissions]) => ({
      permissions: [...permissions].sort(),
      resource,
    }))
    .sort((left, right) => left.resource.localeCompare(right.resource))
})

function createAgentsAccessReaders(
  authorization: AgentAccessAuthorizationInput,
  repository: AgentsRepository
): AccessReaders {
  const actor = authorization.actor
  const permissionGrants = normalizePermissionGrants(authorization.permissionGrants ?? [])

  return {
    actions: {
      getActionMetadataEffect: (query) =>
        Effect.sync(() => findAgentActionMetadata(query.actionId)),
    },
    agentPermissionSnapshots: {
      findAgentPermissionSnapshotEffect: (query) =>
        Effect.sync(() => {
          if (
            actor.type !== "agent" ||
            actor.agentRunId !== query.agentRunId ||
            actor.organizationId !== query.organizationId
          ) {
            return null
          }

          return {
            allowedActionIds: [...(authorization.allowedActionIds ?? [])],
            agentRunId: query.agentRunId,
            id: `agents_access_snapshot_${query.agentRunId}`,
            organizationId: query.organizationId,
            permissions: permissionGrants,
            workspaceId: actor.workspaceId ?? null,
          } satisfies AccessAgentPermissionSnapshotRecord
        }),
    },
    apiKeyScopes: {
      getApiKeyScopeEffect: (query) =>
        Effect.sync(() => {
          if (
            actor.type !== "api_key" ||
            actor.apiKeyId !== query.apiKeyId ||
            actor.organizationId !== query.organizationId
          ) {
            return null
          }

          return {
            apiKeyId: query.apiKeyId,
            configId: actor.configId ?? null,
            environment: actor.environment ?? null,
            organizationId: query.organizationId,
            permissions: permissionGrants,
            workspaceId: actor.workspaceId ?? null,
          } satisfies AccessApiKeyScopeRecord
        }),
    },
    memberships: {
      findMembershipEffect: (query) =>
        Effect.sync(() => {
          if (
            actor.type !== "user" ||
            actor.userId !== query.userId ||
            actor.organizationId !== query.organizationId
          ) {
            return null
          }

          return {
            id: `agents_access_membership_${query.userId}`,
            organizationId: query.organizationId,
            permissions: permissionGrants,
            role: "member",
            userId: query.userId,
          } satisfies AccessMembershipRecord
        }),
    },
    resources: {
      findResourceEffect: (query) =>
        findAgentResourceEffect(repository, query).pipe(
          Effect.mapError(
            (cause) =>
              new AccessReaderError({
                cause,
                operation: `agents.findAccessResource.${query.resourceType}`,
              })
          )
        ),
    },
    workspaces: {
      findWorkspaceEffect: (query) =>
        Effect.succeed({
          id: query.workspaceId,
          name: null,
          organizationId: query.organizationId,
          slug: null,
        }),
    },
  }
}

function findAgentActionMetadata(actionId: string): AccessActionMetadataRecord | null {
  return agentActionMetadata.find((action) => action.id === actionId) ?? null
}

const findAgentResourceEffect = Effect.fn("agents.service.findAccessResource")(function* (
  repository: AgentsRepository,
  query: {
    readonly organizationId: string
    readonly resourceId: string
    readonly resourceType: string
  }
) {
  switch (query.resourceType) {
    case agentApprovalRequestResourceType: {
      const approval = yield* repository.findAgentApprovalRequestByIdEffect({
        approvalRequestId: query.resourceId,
        organizationId: query.organizationId,
      })

      return approval
        ? {
            id: approval.id,
            organizationId: approval.organizationId,
            type: query.resourceType,
            workspaceId: approval.workspaceId,
          }
        : null
    }
    case agentProfileResourceType: {
      const profile = yield* repository.findAgentProfileByIdEffect({
        agentProfileId: query.resourceId,
        organizationId: query.organizationId,
      })

      return profile
        ? {
            id: profile.id,
            organizationId: query.organizationId,
            type: query.resourceType,
            workspaceId: null,
          }
        : null
    }
    case agentRunResourceType: {
      const run = yield* repository.findAgentRunByIdEffect({
        agentRunId: query.resourceId,
        organizationId: query.organizationId,
      })

      return run
        ? {
            id: run.id,
            organizationId: run.organizationId,
            type: query.resourceType,
            workspaceId: run.workspaceId,
          }
        : null
    }
    case agentToolInvocationResourceType: {
      const toolInvocation = yield* repository.findAgentToolInvocationByIdEffect({
        organizationId: query.organizationId,
        toolInvocationId: query.resourceId,
      })

      return toolInvocation
        ? {
            id: toolInvocation.id,
            organizationId: toolInvocation.organizationId,
            type: query.resourceType,
            workspaceId: toolInvocation.workspaceId,
          }
        : null
    }
    default:
      return null
  }
})

function normalizePermissionGrants(
  grants: readonly AccessPermissionGrant[]
): readonly AccessPermissionGrant[] {
  return grants.map((grant) => ({
    permissions: [...new Set(grant.permissions)].sort(),
    resource: grant.resource,
  }))
}
