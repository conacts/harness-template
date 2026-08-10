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
  readonly permissionSnapshot: AgentPermissionSnapshotRecord
  readonly run: AgentRunRecord
}): AgentAccessAuthorizationInput {
  assertPermissionSnapshotMatchesRun(input.permissionSnapshot, input.run)

  return {
    actor: {
      agentProfileId: input.run.agentProfileId,
      agentRunId: input.run.id,
      organizationId: input.run.organizationId,
      type: "agent",
      workspaceId: input.run.workspaceId,
    },
    allowedActionIds: [...input.allowedActionIds],
    permissionGrants: permissionKeysToGrants(input.permissionSnapshot.permissionsJson),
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
