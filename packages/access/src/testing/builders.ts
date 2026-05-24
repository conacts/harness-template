import type {
  AccessActionMetadataRecord,
  AccessAgentPermissionSnapshotRecord,
  AccessApiKeyScopeRecord,
  AccessMembershipRecord,
  AccessPermissionGrant,
  AccessResourceOwnershipRecord,
  AccessWorkspaceRecord,
} from "../readers.js"

export function buildAccessPermissionGrant(
  overrides: Partial<AccessPermissionGrant> = {}
): AccessPermissionGrant {
  return {
    permissions: overrides.permissions ?? ["read"],
    resource: overrides.resource ?? "workspace",
  }
}

export function buildAccessMembershipRecord(
  overrides: Partial<AccessMembershipRecord> = {}
): AccessMembershipRecord {
  return {
    id: overrides.id ?? "member_123",
    organizationId: overrides.organizationId ?? "org_123",
    permissions: overrides.permissions ?? [buildAccessPermissionGrant()],
    role: overrides.role ?? "member",
    userId: overrides.userId ?? "user_123",
  }
}

export function buildAccessWorkspaceRecord(
  overrides: Partial<AccessWorkspaceRecord> = {}
): AccessWorkspaceRecord {
  return {
    id: overrides.id ?? "workspace_123",
    name: overrides.name ?? "Default Workspace",
    organizationId: overrides.organizationId ?? "org_123",
    slug: overrides.slug ?? "default",
  }
}

export function buildAccessApiKeyScopeRecord(
  overrides: Partial<AccessApiKeyScopeRecord> = {}
): AccessApiKeyScopeRecord {
  return {
    apiKeyId: overrides.apiKeyId ?? "key_123",
    configId: overrides.configId ?? "org_test",
    environment: overrides.environment ?? "test",
    organizationId: overrides.organizationId ?? "org_123",
    permissions: overrides.permissions ?? [buildAccessPermissionGrant()],
    workspaceId: overrides.workspaceId ?? null,
  }
}

export function buildAccessAgentPermissionSnapshotRecord(
  overrides: Partial<AccessAgentPermissionSnapshotRecord> = {}
): AccessAgentPermissionSnapshotRecord {
  return {
    allowedActionIds: overrides.allowedActionIds ?? ["workspaces.get"],
    agentRunId: overrides.agentRunId ?? "agent_run_123",
    id: overrides.id ?? "agent_permission_snapshot_123",
    organizationId: overrides.organizationId ?? "org_123",
    permissions: overrides.permissions ?? [buildAccessPermissionGrant()],
    workspaceId: overrides.workspaceId ?? "workspace_123",
  }
}

export function buildAccessResourceOwnershipRecord(
  overrides: Partial<AccessResourceOwnershipRecord> = {}
): AccessResourceOwnershipRecord {
  return {
    id: overrides.id ?? "workspace_123",
    organizationId: overrides.organizationId ?? "org_123",
    type: overrides.type ?? "workspace",
    workspaceId: overrides.workspaceId ?? "workspace_123",
  }
}

export function buildAccessActionMetadataRecord(
  overrides: Partial<AccessActionMetadataRecord> = {}
): AccessActionMetadataRecord {
  return {
    id: overrides.id ?? "workspaces.get",
    kind: overrides.kind ?? "query",
    owner: overrides.owner ?? "@repo/workspaces",
    requiredPermissions: overrides.requiredPermissions ?? [buildAccessPermissionGrant()],
    tool: overrides.tool ?? null,
    trustedActorTypes: overrides.trustedActorTypes ?? [],
    visibility: overrides.visibility ?? "public",
  }
}
