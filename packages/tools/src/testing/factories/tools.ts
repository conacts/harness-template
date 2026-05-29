import type {
  ToolActorTestInput,
  ToolExecutionContextTestInput,
  ToolPermissionRequirementTestInput,
} from "../types.js"

export function buildToolActor(overrides: Partial<ToolActorTestInput> = {}): ToolActorTestInput {
  return {
    id: "user_123",
    type: "user",
    ...overrides,
  }
}

export function buildToolExecutionContext(
  overrides: Partial<ToolExecutionContextTestInput> = {}
): ToolExecutionContextTestInput {
  return {
    actor: buildToolActor(),
    agentRunId: null,
    authorization: {
      actor: {
        organizationId: "org_123",
        type: "user",
        userId: "user_123",
        workspaceId: "workspace_123",
      },
      permissionGrants: [],
    },
    chatId: null,
    correlationId: "corr_tools_test",
    idempotencyKey: "idem_tools_test",
    messageId: null,
    organizationId: "org_123",
    requestId: "req_tools_test",
    workspaceId: "workspace_123",
    workflowRunId: null,
    ...overrides,
  }
}

export function buildToolPermissionRequirement(
  overrides: Partial<ToolPermissionRequirementTestInput> = {}
): ToolPermissionRequirementTestInput {
  return {
    permissions: ["execute"],
    resource: "tools",
    ...overrides,
  }
}
