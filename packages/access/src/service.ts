import { Effect } from "effect"

import { AccessDeniedError } from "./errors.js"
import type { AccessActionMetadataRecord, AccessPermissionGrant, AccessReaders } from "./readers.js"
import { accessReadersEffect } from "./readers.js"
import {
  type AgentAccessActor,
  type AccessDecision,
  type AccessDeniedDecision,
  type AccessDenialReasonCode,
  type AccessPermissionRequirement,
  type AccessPermissionRequirementInput,
  type AccessRequest,
  type AccessRequestInput,
  type AccessTrustedActorType,
  type ApiKeyAccessActor,
  createAccessAllowedDecision,
  createAccessDeniedDecision,
  createAccessPermissionKey,
  isAccessTrustedActorType,
  normalizeAccessRequestEffect,
  type SystemAccessActor,
  type UserAccessActor,
  type WorkflowAccessActor,
} from "./vocabulary.js"

export type AuthorizeAccessInput = AccessRequestInput

export type RequirePermissionInput = {
  readonly actor: AccessRequestInput["actor"]
  readonly organizationId: string
  readonly permission: string
  readonly permissionResource: string
  readonly resource?: AccessRequestInput["resource"]
  readonly workspaceId?: string | null
}

export const authorizeEffect = Effect.fn("access.service.authorize")(function* (
  input: AuthorizeAccessInput
) {
  const request = normalizeAccessRequestScope(yield* normalizeAccessRequestEffect(input))
  const readers = yield* accessReadersEffect

  return yield* authorizeNormalizedRequestEffect(readers, request)
})

export const requireAuthorizedEffect = Effect.fn("access.service.requireAuthorized")(function* (
  input: AuthorizeAccessInput
) {
  const decision = yield* authorizeEffect(input)

  if (!decision.allowed) {
    return yield* Effect.fail(new AccessDeniedError({ decision }))
  }

  return decision
})

export const requirePermissionEffect = Effect.fn("access.service.requirePermission")(function* (
  input: RequirePermissionInput
) {
  return yield* requireAuthorizedEffect({
    actor: input.actor,
    organizationId: input.organizationId,
    requiredPermissions: [
      {
        permissions: [input.permission],
        resource: input.permissionResource,
      },
    ],
    resource: input.resource,
    workspaceId: input.workspaceId,
  })
})

const authorizeNormalizedRequestEffect = Effect.fn("access.service.authorizeNormalized")(function* (
  readers: AccessReaders,
  request: AccessRequest
) {
  const actorScopeDenial = denyInvalidActorScope(request)

  if (actorScopeDenial) {
    return actorScopeDenial
  }

  const workspaceDenial = yield* denyInvalidWorkspaceScopeEffect(readers, request)

  if (workspaceDenial) {
    return workspaceDenial
  }

  const resourceDenial = yield* denyInvalidResourceScopeEffect(readers, request)

  if (resourceDenial) {
    return resourceDenial
  }

  const action = yield* resolveActionMetadataEffect(readers, request)

  if (action instanceof ActionResolutionDenied) {
    return action.decision
  }

  const trustedActorDecision = resolveTrustedActorDecision(request, action)

  if (trustedActorDecision) {
    return trustedActorDecision
  }

  const requirements = resolvePermissionRequirements(request, action)

  if (requirements instanceof PermissionResolutionDenied) {
    return requirements.decision
  }

  return yield* authorizeActorPermissionsEffect(readers, request, action, requirements.values)
})

const authorizeActorPermissionsEffect = Effect.fn("access.service.authorizeActorPermissions")(
  function* (
    readers: AccessReaders,
    request: AccessRequest,
    action: AccessActionMetadataRecord | null,
    requirements: readonly AccessPermissionRequirement[]
  ) {
    switch (request.actor.type) {
      case "agent":
        return yield* authorizeAgentActorPolicyEffect(
          readers,
          request.actor,
          request,
          action,
          requirements
        )
      case "api_key":
        return yield* authorizeApiKeyActorPolicyEffect(
          readers,
          request.actor,
          request,
          requirements
        )
      case "system":
        return authorizeTrustedActorPolicy(request.actor, request)
      case "user":
        return yield* authorizeUserActorPolicyEffect(readers, request.actor, request, requirements)
      case "workflow":
        return authorizeTrustedActorPolicy(request.actor, request)
    }
  }
)

const authorizeUserActorPolicyEffect = Effect.fn("access.service.authorizeUserActorPolicy")(
  function* (
    readers: AccessReaders,
    actor: UserAccessActor,
    request: AccessRequest,
    requirements: readonly AccessPermissionRequirement[]
  ) {
    const membership = yield* readers.memberships.findMembershipEffect({
      organizationId: request.organizationId,
      userId: actor.userId,
    })

    if (!membership) {
      return deny(request, "membership_missing", "Actor is not a member of this organization.")
    }

    return authorizePermissionGrants({
      deniedReasonCode: "permission_missing",
      deniedSummaryPrefix: "Actor is missing required permission",
      grants: membership.permissions,
      request,
      requirements,
    })
  }
)

const authorizeApiKeyActorPolicyEffect = Effect.fn("access.service.authorizeApiKeyActorPolicy")(
  function* (
    readers: AccessReaders,
    actor: ApiKeyAccessActor,
    request: AccessRequest,
    requirements: readonly AccessPermissionRequirement[]
  ) {
    const scope = yield* readers.apiKeyScopes.getApiKeyScopeEffect({
      apiKeyId: actor.apiKeyId,
      organizationId: request.organizationId,
    })

    if (!scope || scope.organizationId !== request.organizationId) {
      return deny(
        request,
        "api_key_scope_denied",
        "API key is not scoped to the requested organization."
      )
    }

    if (
      actor.configId !== null &&
      actor.configId.length > 0 &&
      scope.configId !== null &&
      scope.configId.length > 0 &&
      actor.configId !== scope.configId
    ) {
      return deny(request, "api_key_scope_denied", "API key scope does not match the actor.")
    }

    if (
      actor.environment !== null &&
      actor.environment.length > 0 &&
      scope.environment !== null &&
      scope.environment.length > 0 &&
      actor.environment !== scope.environment
    ) {
      return deny(request, "api_key_scope_denied", "API key environment does not match the actor.")
    }

    const workspaceDenial =
      denyScopedWorkspaceMismatch({
        request,
        safeSummary: "API key scope is outside the requested workspace.",
        workspaceId: scope.workspaceId,
      }) ??
      denyScopedWorkspaceMismatch({
        request,
        safeSummary: "API key actor is outside the scoped workspace.",
        workspaceId: actor.workspaceId,
      })

    if (workspaceDenial) {
      return workspaceDenial
    }

    return authorizePermissionGrants({
      deniedReasonCode: "api_key_scope_denied",
      deniedSummaryPrefix: "API key is missing required permission",
      grants: scope.permissions,
      request,
      requirements,
    })
  }
)

const authorizeAgentActorPolicyEffect = Effect.fn("access.service.authorizeAgentActorPolicy")(
  function* (
    readers: AccessReaders,
    actor: AgentAccessActor,
    request: AccessRequest,
    action: AccessActionMetadataRecord | null,
    requirements: readonly AccessPermissionRequirement[]
  ) {
    const snapshot = yield* readers.agentPermissionSnapshots.findAgentPermissionSnapshotEffect({
      agentRunId: actor.agentRunId,
      organizationId: request.organizationId,
    })

    if (!snapshot) {
      return deny(request, "agent_permission_denied", "Agent run permission snapshot is missing.")
    }

    const workspaceDenial =
      denyScopedWorkspaceMismatch({
        request,
        safeSummary: "Agent run is outside the requested workspace.",
        workspaceId: snapshot.workspaceId,
      }) ??
      denyScopedWorkspaceMismatch({
        request,
        safeSummary: "Agent actor is outside the scoped workspace.",
        workspaceId: actor.workspaceId,
      })

    if (workspaceDenial) {
      return workspaceDenial
    }

    if (action && !snapshot.allowedActionIds.includes(action.id)) {
      return deny(request, "agent_action_denied", "Agent run is not allowed to invoke this action.")
    }

    return authorizePermissionGrants({
      deniedReasonCode: "agent_permission_denied",
      deniedSummaryPrefix: "Agent run is missing required delegated permission",
      grants: snapshot.permissions,
      request,
      requirements,
    })
  }
)

function authorizeTrustedActorPolicy(
  _actor: SystemAccessActor | WorkflowAccessActor,
  request: AccessRequest
): AccessDecision {
  return deny(request, "trusted_actor_required", "Action requires an explicitly trusted actor.")
}

const resolveActionMetadataEffect = Effect.fn("access.service.resolveActionMetadata")(function* (
  readers: AccessReaders,
  request: AccessRequest
) {
  if (request.actionId === null || request.actionId.length === 0) {
    return null
  }

  const action = yield* readers.actions.getActionMetadataEffect({
    actionId: request.actionId,
  })

  if (!action) {
    return new ActionResolutionDenied(
      deny(
        request,
        "action_not_found",
        `Action ${request.actionId} is not registered for access checks.`
      )
    )
  }

  return action
})

function resolveTrustedActorDecision(
  request: AccessRequest,
  action: AccessActionMetadataRecord | null
): AccessDecision | null {
  if (!action) {
    return null
  }

  const trusted =
    isTrustedActorType(request.actor.type) && action.trustedActorTypes.includes(request.actor.type)

  if (action.visibility === "internal" && !trusted) {
    return deny(request, "action_visibility_denied", "Action is not visible to this actor.")
  }

  if (!trusted) {
    return null
  }

  return createAccessAllowedDecision({
    request,
    safeSummary: "Access allowed for trusted actor.",
  })
}

function isTrustedActorType(
  actorType: AccessRequest["actor"]["type"]
): actorType is AccessTrustedActorType {
  return isAccessTrustedActorType(actorType)
}

function resolvePermissionRequirements(
  request: AccessRequest,
  action: AccessActionMetadataRecord | null
): PermissionRequirementsResolution {
  if (!action) {
    if (request.requiredPermissions.length === 0) {
      return new PermissionResolutionDenied(
        deny(
          request,
          "action_metadata_missing",
          "Access request must include an action id or explicit permission requirements."
        )
      )
    }

    return {
      values: request.requiredPermissions,
    }
  }

  if (action.requiredPermissions.length === 0) {
    return new PermissionResolutionDenied(
      deny(request, "action_permission_missing", "Action does not declare permission requirements.")
    )
  }

  return {
    values: mergePermissionRequirements([
      ...action.requiredPermissions,
      ...request.requiredPermissions,
    ]),
  }
}

function authorizePermissionGrants(input: {
  readonly deniedReasonCode: AccessDenialReasonCode
  readonly deniedSummaryPrefix: string
  readonly grants: readonly AccessPermissionGrant[]
  readonly request: AccessRequest
  readonly requirements: readonly AccessPermissionRequirement[]
}): AccessDecision {
  const missingPermissionKeys = collectMissingPermissionKeys(input.grants, input.requirements)

  if (missingPermissionKeys.length > 0) {
    return deny(
      input.request,
      input.deniedReasonCode,
      `${input.deniedSummaryPrefix} ${formatPermissionKeys(missingPermissionKeys)}.`
    )
  }

  return createAccessAllowedDecision({
    request: input.request,
  })
}

function denyScopedWorkspaceMismatch(input: {
  readonly request: AccessRequest
  readonly safeSummary: string
  readonly workspaceId: string | null
}): AccessDeniedDecision | null {
  if (
    input.workspaceId !== null &&
    input.request.workspaceId !== null &&
    input.workspaceId !== input.request.workspaceId
  ) {
    return deny(input.request, "workspace_out_of_scope", input.safeSummary)
  }

  return null
}

const denyInvalidWorkspaceScopeEffect = Effect.fn("access.service.denyInvalidWorkspaceScope")(
  function* (readers: AccessReaders, request: AccessRequest) {
    if (
      request.actor.workspaceId !== null &&
      request.workspaceId !== null &&
      request.actor.workspaceId !== request.workspaceId
    ) {
      return deny(request, "workspace_out_of_scope", "Actor is outside the requested workspace.")
    }

    if (request.workspaceId === null || request.workspaceId.length === 0) {
      return null
    }

    const workspace = yield* readers.workspaces.findWorkspaceEffect({
      organizationId: request.organizationId,
      workspaceId: request.workspaceId,
    })

    if (!workspace) {
      return deny(
        request,
        "workspace_out_of_scope",
        "Workspace is outside the requested organization."
      )
    }

    return null
  }
)

const denyInvalidResourceScopeEffect = Effect.fn("access.service.denyInvalidResourceScope")(
  function* (readers: AccessReaders, request: AccessRequest) {
    const resource = request.resource

    if (!resource) {
      return null
    }

    if (resource.organizationId !== null && resource.organizationId !== request.organizationId) {
      return deny(
        request,
        "resource_tenant_mismatch",
        "Resource is outside the requested organization."
      )
    }

    if (
      resource.workspaceId !== null &&
      request.workspaceId !== null &&
      resource.workspaceId !== request.workspaceId
    ) {
      return deny(request, "workspace_out_of_scope", "Resource is outside the requested workspace.")
    }

    if (
      request.actor.workspaceId !== null &&
      resource.workspaceId !== null &&
      request.actor.workspaceId !== resource.workspaceId
    ) {
      return deny(request, "workspace_out_of_scope", "Actor is outside the resource workspace.")
    }

    if (resource.id === null || resource.id.length === 0) {
      return null
    }

    const persistedResource = yield* readers.resources.findResourceEffect({
      organizationId: request.organizationId,
      resourceId: resource.id,
      resourceType: resource.type,
    })

    if (!persistedResource) {
      return deny(
        request,
        "resource_not_found",
        "Requested resource was not found in this organization."
      )
    }

    if (
      persistedResource.workspaceId !== null &&
      request.workspaceId !== null &&
      persistedResource.workspaceId !== request.workspaceId
    ) {
      return deny(request, "workspace_out_of_scope", "Resource is outside the requested workspace.")
    }

    if (
      request.actor.workspaceId !== null &&
      persistedResource.workspaceId !== null &&
      request.actor.workspaceId !== persistedResource.workspaceId
    ) {
      return deny(request, "workspace_out_of_scope", "Actor is outside the resource workspace.")
    }

    return null
  }
)

function denyInvalidActorScope(request: AccessRequest): AccessDeniedDecision | null {
  if (
    request.actor.organizationId !== null &&
    request.actor.organizationId !== request.organizationId
  ) {
    return deny(
      request,
      "actor_organization_missing",
      "Actor is outside the requested organization."
    )
  }

  return null
}

function normalizeAccessRequestScope(request: AccessRequest): AccessRequest {
  return {
    ...request,
    workspaceId: request.workspaceId ?? request.resource?.workspaceId ?? request.actor.workspaceId,
  }
}

function deny(
  request: AccessRequest,
  reasonCode: AccessDenialReasonCode,
  safeSummary: string
): AccessDeniedDecision {
  return createAccessDeniedDecision({
    reasonCode,
    request,
    safeSummary,
  })
}

function collectMissingPermissionKeys(
  grants: readonly AccessPermissionGrant[],
  requirements: readonly AccessPermissionRequirement[]
): string[] {
  const grantedPermissionKeys = new Set(
    grants.flatMap((grant) =>
      grant.permissions.map((permission) =>
        createAccessPermissionKey({
          permission,
          resource: grant.resource,
        })
      )
    )
  )
  const missingPermissionKeys = requirements.flatMap((requirement) =>
    requirement.permissions
      .map((permission) =>
        createAccessPermissionKey({
          permission,
          resource: requirement.resource,
        })
      )
      .filter((permissionKey) => !grantedPermissionKeys.has(permissionKey))
  )

  return [...new Set(missingPermissionKeys)].sort()
}

function mergePermissionRequirements(
  requirements: readonly AccessPermissionRequirementInput[]
): AccessPermissionRequirement[] {
  const permissionsByResource = new Map<string, Set<string>>()

  for (const requirement of requirements) {
    let permissions = permissionsByResource.get(requirement.resource)

    if (!permissions) {
      permissions = new Set()
      permissionsByResource.set(requirement.resource, permissions)
    }

    for (const permission of requirement.permissions) {
      permissions.add(permission)
    }
  }

  return [...permissionsByResource.entries()]
    .map(([resource, permissions]) => ({
      permissions: [...permissions].sort(),
      resource,
    }))
    .sort((left, right) => left.resource.localeCompare(right.resource))
}

function formatPermissionKeys(permissionKeys: readonly string[]): string {
  return permissionKeys.join(", ")
}

type PermissionRequirementsResolution =
  | {
      readonly values: readonly AccessPermissionRequirement[]
    }
  | PermissionResolutionDenied

class ActionResolutionDenied {
  constructor(readonly decision: AccessDeniedDecision) {}
}

class PermissionResolutionDenied {
  constructor(readonly decision: AccessDeniedDecision) {}
}
