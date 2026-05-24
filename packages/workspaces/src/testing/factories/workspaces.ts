import type { WorkspaceActorContext } from "../../actors.js"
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
  return {
    actorId: "key_123",
    actorType: "api_key",
    configId: "org_test",
    environment: "test",
    organizationId: "org_123",
    ...overrides,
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
