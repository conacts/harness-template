import type { WorkspaceActorContext } from "../../actors.js"
import type { WorkspaceAccessAuthorizationInput } from "../../actors.js"
import type { CreateWorkspaceRecordInput, WorkspaceRecord } from "../../repository.js"
import { workspaceRecordTimestamp } from "../types.js"

export function buildCreateWorkspaceRecordInput(
  overrides: Partial<CreateWorkspaceRecordInput> = {}
): CreateWorkspaceRecordInput {
  return {
    id: "workspace_123",
    name: "Control Plane",
    organizationId: "org_123",
    slug: "control-plane",
    ...overrides,
  }
}

export function buildWorkspaceRecord(overrides: Partial<WorkspaceRecord> = {}): WorkspaceRecord {
  const input = buildCreateWorkspaceRecordInput(overrides)

  return {
    createdAt: workspaceRecordTimestamp,
    description: input.description ?? null,
    id: input.id,
    name: input.name,
    organizationId: input.organizationId,
    slug: input.slug,
    updatedAt: workspaceRecordTimestamp,
    ...overrides,
  }
}

export function buildWorkspaceActorContext(
  overrides: Partial<WorkspaceActorContext> = {}
): WorkspaceActorContext {
  const actor = {
    actorId: "key_123",
    actorType: "api_key",
    configId: "org_test",
    environment: "test",
    organizationId: "org_123",
    ...overrides,
  } satisfies Omit<WorkspaceActorContext, "authorization"> &
    Pick<Partial<WorkspaceActorContext>, "authorization">

  return {
    ...actor,
    authorization: overrides.authorization ?? buildWorkspaceAccessAuthorization(actor),
  }
}

export function buildWorkspaceUserActorContext(
  overrides: Partial<WorkspaceActorContext> = {}
): WorkspaceActorContext {
  return buildWorkspaceActorContext({
    actorId: "user_123",
    actorType: "user",
    configId: "user_dev",
    environment: "dev",
    organizationId: null,
    ...overrides,
  })
}

export function buildWorkspaceAccessAuthorization(
  actor: Omit<WorkspaceActorContext, "authorization"> = {
    actorId: "key_123",
    actorType: "api_key",
    configId: "org_test",
    environment: "test",
    organizationId: "org_123",
  },
  permissionGrants: WorkspaceAccessAuthorizationInput["permissionGrants"] = [
    { permissions: ["create", "delete", "read", "update"], resource: "workspace" },
  ]
): WorkspaceAccessAuthorizationInput {
  return {
    actor: createAccessActor(actor),
    permissionGrants,
  }
}

function createAccessActor(
  actor: Omit<WorkspaceActorContext, "authorization">
): WorkspaceAccessAuthorizationInput["actor"] {
  switch (actor.actorType) {
    case "api_key":
      return {
        apiKeyId: actor.actorId,
        configId: actor.configId,
        environment: actor.environment,
        organizationId: actor.organizationId,
        type: "api_key",
      }
    case "user":
      return {
        organizationId: actor.organizationId,
        type: "user",
        userId: actor.actorId,
      }
    case "system":
      return {
        organizationId: actor.organizationId,
        systemId: actor.actorId,
        type: "system",
      }
    case "workflow":
      return {
        organizationId: actor.organizationId,
        type: "workflow",
        workflowId: actor.actorId,
      }
    case "ai":
    case "connector":
      return {
        organizationId: actor.organizationId,
        systemId: actor.actorId,
        type: "system",
      }
  }
}
