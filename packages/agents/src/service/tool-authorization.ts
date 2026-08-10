import type { AccessPermissionGrant } from "@repo/access"

import type { AgentAccessAuthorizationInput } from "../agents.js"
import type { AgentPermissionSnapshotRecord, AgentRunRecord } from "../repository/index.js"

export function createAgentRunActor(run: AgentRunRecord): {
  readonly id: string
  readonly type: "agent"
} {
  return {
    id: run.id,
    type: "agent",
  }
}

export function createAgentRunAuthorization(input: {
  readonly allowedActionIds: readonly string[]
  readonly permissionGrants?: readonly AccessPermissionGrant[]
  readonly permissionSnapshot: AgentPermissionSnapshotRecord
  readonly run: AgentRunRecord
}): AgentAccessAuthorizationInput {
  assertPermissionSnapshotMatchesRun(input.permissionSnapshot, input.run)
  const permissionGrants =
    input.permissionGrants ?? permissionKeysToGrants(input.permissionSnapshot.permissionsJson)

  if (input.permissionGrants !== undefined) {
    assertPermissionGrantsAllowedBySnapshot(input.permissionGrants, input.permissionSnapshot)
  }

  return {
    actor: {
      agentProfileId: input.run.agentProfileId,
      agentRunId: input.run.id,
      organizationId: input.run.organizationId,
      type: "agent",
      workspaceId: input.run.workspaceId,
    },
    allowedActionIds: [...input.allowedActionIds],
    permissionGrants: permissionGrants.map((grant) => ({
      permissions: [...grant.permissions],
      resource: grant.resource,
    })),
  }
}

function assertPermissionGrantsAllowedBySnapshot(
  permissionGrants: readonly AccessPermissionGrant[],
  permissionSnapshot: AgentPermissionSnapshotRecord
) {
  const allowedPermissionKeys = new Set(permissionSnapshot.permissionsJson)

  for (const grant of permissionGrants) {
    for (const permission of grant.permissions) {
      const permissionKey = `${grant.resource}:${permission}`

      if (!allowedPermissionKeys.has(permissionKey)) {
        throw new Error(
          `Agent execution permission is absent from the run snapshot: ${permissionKey}.`
        )
      }
    }
  }
}

function permissionKeysToGrants(
  permissionKeys: readonly string[]
): readonly AccessPermissionGrant[] {
  const grants = new Map<string, Set<string>>()

  for (const permissionKey of permissionKeys) {
    const separatorIndex = permissionKey.indexOf(":")

    if (separatorIndex <= 0 || separatorIndex === permissionKey.length - 1) {
      throw new Error(`Invalid agent permission snapshot key: ${permissionKey}.`)
    }

    const resource = permissionKey.slice(0, separatorIndex)
    const permission = permissionKey.slice(separatorIndex + 1)
    const permissions = grants.get(resource) ?? new Set<string>()

    permissions.add(permission)
    grants.set(resource, permissions)
  }

  return [...grants.entries()]
    .map(([resource, permissions]) => ({
      permissions: [...permissions].sort(),
      resource,
    }))
    .sort((left, right) => left.resource.localeCompare(right.resource))
}

function assertPermissionSnapshotMatchesRun(
  permissionSnapshot: AgentPermissionSnapshotRecord,
  run: AgentRunRecord
) {
  if (
    permissionSnapshot.agentRunId !== run.id ||
    permissionSnapshot.organizationId !== run.organizationId ||
    permissionSnapshot.workspaceId !== run.workspaceId
  ) {
    throw new Error("Agent execution authorization requires the run permission snapshot.")
  }
}
