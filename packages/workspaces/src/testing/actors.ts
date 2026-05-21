import type { WorkspaceActorContext } from "../actors.js"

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
    configId: "user_dev",
    environment: "dev",
    organizationId: null,
    ...overrides,
  })
}
