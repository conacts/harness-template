import type {
  AgentRunStepKind,
  AgentRunStepStatus,
  AgentToolInvocationStatus,
} from "../../agents.js"
import type {
  CreateAgentApprovalRequestRecordInput,
  CreateAgentArtifactRecordInput,
  CreateAgentPermissionSnapshotRecordInput,
  CreateAgentProfileRecordInput,
  CreateAgentRunRecordInput,
  CreateAgentRunStepRecordInput,
  CreateAgentToolInvocationRecordInput,
} from "../../repository/index.js"
import {
  buildCreateAgentApprovalRequestRecordInput,
  buildCreateAgentArtifactRecordInput,
  buildCreateAgentPermissionSnapshotRecordInput,
  buildCreateAgentProfileRecordInput,
  buildCreateAgentRunRecordInput,
  buildCreateAgentRunStepRecordInput,
  buildCreateAgentToolInvocationRecordInput,
} from "../factories/index.js"

export class AgentProfileRecordInputBuilder {
  private constructor(private readonly value: Partial<CreateAgentProfileRecordInput>) {}

  static create(
    overrides: Partial<CreateAgentProfileRecordInput> = {}
  ): AgentProfileRecordInputBuilder {
    return new AgentProfileRecordInputBuilder(buildCreateAgentProfileRecordInput(overrides))
  }

  with(overrides: Partial<CreateAgentProfileRecordInput>): AgentProfileRecordInputBuilder {
    return new AgentProfileRecordInputBuilder({
      ...this.value,
      ...overrides,
    })
  }

  forOrganization(organizationId: string): AgentProfileRecordInputBuilder {
    return this.with({ organizationId })
  }

  name(name: string): AgentProfileRecordInputBuilder {
    return this.with({ name })
  }

  slug(slug: string): AgentProfileRecordInputBuilder {
    return this.with({ slug })
  }

  modelProfile(defaultModelProfile: string): AgentProfileRecordInputBuilder {
    return this.with({ defaultModelProfile })
  }

  build(): CreateAgentProfileRecordInput {
    return buildCreateAgentProfileRecordInput(this.value)
  }
}

export class AgentRunRecordInputBuilder {
  private constructor(private readonly value: Partial<CreateAgentRunRecordInput>) {}

  static create(overrides: Partial<CreateAgentRunRecordInput> = {}): AgentRunRecordInputBuilder {
    return new AgentRunRecordInputBuilder(buildCreateAgentRunRecordInput(overrides))
  }

  with(overrides: Partial<CreateAgentRunRecordInput>): AgentRunRecordInputBuilder {
    return new AgentRunRecordInputBuilder({
      ...this.value,
      ...overrides,
    })
  }

  forOrganization(organizationId: string): AgentRunRecordInputBuilder {
    return this.with({ organizationId })
  }

  forWorkspace(workspaceId: string | null): AgentRunRecordInputBuilder {
    return this.with({ workspaceId })
  }

  forProfile(agentProfileId: string | null): AgentRunRecordInputBuilder {
    return this.with({ agentProfileId })
  }

  objective(objective: string): AgentRunRecordInputBuilder {
    return this.with({ objective })
  }

  allowedTools(allowedToolIdsJson: readonly string[]): AgentRunRecordInputBuilder {
    return this.with({ allowedToolIdsJson })
  }

  build(): CreateAgentRunRecordInput {
    return buildCreateAgentRunRecordInput(this.value)
  }
}

export class AgentPermissionSnapshotRecordInputBuilder {
  private constructor(private readonly value: Partial<CreateAgentPermissionSnapshotRecordInput>) {}

  static create(
    overrides: Partial<CreateAgentPermissionSnapshotRecordInput> = {}
  ): AgentPermissionSnapshotRecordInputBuilder {
    return new AgentPermissionSnapshotRecordInputBuilder(
      buildCreateAgentPermissionSnapshotRecordInput(overrides)
    )
  }

  with(
    overrides: Partial<CreateAgentPermissionSnapshotRecordInput>
  ): AgentPermissionSnapshotRecordInputBuilder {
    return new AgentPermissionSnapshotRecordInputBuilder({
      ...this.value,
      ...overrides,
    })
  }

  forRun(agentRunId: string): AgentPermissionSnapshotRecordInputBuilder {
    return this.with({ agentRunId })
  }

  forOrganization(organizationId: string): AgentPermissionSnapshotRecordInputBuilder {
    return this.with({ organizationId })
  }

  permissions(permissionsJson: readonly string[]): AgentPermissionSnapshotRecordInputBuilder {
    return this.with({ permissionsJson })
  }

  allowedTools(allowedToolIdsJson: readonly string[]): AgentPermissionSnapshotRecordInputBuilder {
    return this.with({ allowedToolIdsJson })
  }

  build(): CreateAgentPermissionSnapshotRecordInput {
    return buildCreateAgentPermissionSnapshotRecordInput(this.value)
  }
}

export class AgentRunStepRecordInputBuilder {
  private constructor(private readonly value: Partial<CreateAgentRunStepRecordInput>) {}

  static create(
    overrides: Partial<CreateAgentRunStepRecordInput> = {}
  ): AgentRunStepRecordInputBuilder {
    return new AgentRunStepRecordInputBuilder(buildCreateAgentRunStepRecordInput(overrides))
  }

  with(overrides: Partial<CreateAgentRunStepRecordInput>): AgentRunStepRecordInputBuilder {
    return new AgentRunStepRecordInputBuilder({
      ...this.value,
      ...overrides,
    })
  }

  forRun(agentRunId: string): AgentRunStepRecordInputBuilder {
    return this.with({ agentRunId })
  }

  forOrganization(organizationId: string): AgentRunStepRecordInputBuilder {
    return this.with({ organizationId })
  }

  sequence(sequence: number): AgentRunStepRecordInputBuilder {
    return this.with({ sequence })
  }

  kind(kind: AgentRunStepKind): AgentRunStepRecordInputBuilder {
    return this.with({ kind })
  }

  status(status: AgentRunStepStatus): AgentRunStepRecordInputBuilder {
    return this.with({ status })
  }

  title(title: string): AgentRunStepRecordInputBuilder {
    return this.with({ title })
  }

  build(): CreateAgentRunStepRecordInput {
    return buildCreateAgentRunStepRecordInput(this.value)
  }
}

export class AgentToolInvocationRecordInputBuilder {
  private constructor(private readonly value: Partial<CreateAgentToolInvocationRecordInput>) {}

  static create(
    overrides: Partial<CreateAgentToolInvocationRecordInput> = {}
  ): AgentToolInvocationRecordInputBuilder {
    return new AgentToolInvocationRecordInputBuilder(
      buildCreateAgentToolInvocationRecordInput(overrides)
    )
  }

  with(
    overrides: Partial<CreateAgentToolInvocationRecordInput>
  ): AgentToolInvocationRecordInputBuilder {
    return new AgentToolInvocationRecordInputBuilder({
      ...this.value,
      ...overrides,
    })
  }

  forRun(agentRunId: string): AgentToolInvocationRecordInputBuilder {
    return this.with({ agentRunId })
  }

  forOrganization(organizationId: string): AgentToolInvocationRecordInputBuilder {
    return this.with({ organizationId })
  }

  tool(input: {
    readonly toolId: string
    readonly toolName: string
  }): AgentToolInvocationRecordInputBuilder {
    return this.with(input)
  }

  status(status: AgentToolInvocationStatus): AgentToolInvocationRecordInputBuilder {
    return this.with({ status })
  }

  build(): CreateAgentToolInvocationRecordInput {
    return buildCreateAgentToolInvocationRecordInput(this.value)
  }
}

export class AgentApprovalRequestRecordInputBuilder {
  private constructor(private readonly value: Partial<CreateAgentApprovalRequestRecordInput>) {}

  static create(
    overrides: Partial<CreateAgentApprovalRequestRecordInput> = {}
  ): AgentApprovalRequestRecordInputBuilder {
    return new AgentApprovalRequestRecordInputBuilder(
      buildCreateAgentApprovalRequestRecordInput(overrides)
    )
  }

  with(
    overrides: Partial<CreateAgentApprovalRequestRecordInput>
  ): AgentApprovalRequestRecordInputBuilder {
    return new AgentApprovalRequestRecordInputBuilder({
      ...this.value,
      ...overrides,
    })
  }

  forRun(agentRunId: string): AgentApprovalRequestRecordInputBuilder {
    return this.with({ agentRunId })
  }

  forOrganization(organizationId: string): AgentApprovalRequestRecordInputBuilder {
    return this.with({ organizationId })
  }

  forToolInvocation(toolInvocationId: string | null): AgentApprovalRequestRecordInputBuilder {
    return this.with({ toolInvocationId })
  }

  reason(reason: string): AgentApprovalRequestRecordInputBuilder {
    return this.with({ reason })
  }

  build(): CreateAgentApprovalRequestRecordInput {
    return buildCreateAgentApprovalRequestRecordInput(this.value)
  }
}

export class AgentArtifactRecordInputBuilder {
  private constructor(private readonly value: Partial<CreateAgentArtifactRecordInput>) {}

  static create(
    overrides: Partial<CreateAgentArtifactRecordInput> = {}
  ): AgentArtifactRecordInputBuilder {
    return new AgentArtifactRecordInputBuilder(buildCreateAgentArtifactRecordInput(overrides))
  }

  with(overrides: Partial<CreateAgentArtifactRecordInput>): AgentArtifactRecordInputBuilder {
    return new AgentArtifactRecordInputBuilder({
      ...this.value,
      ...overrides,
    })
  }

  forRun(agentRunId: string): AgentArtifactRecordInputBuilder {
    return this.with({ agentRunId })
  }

  forOrganization(organizationId: string): AgentArtifactRecordInputBuilder {
    return this.with({ organizationId })
  }

  resource(input: {
    readonly resourceId: string
    readonly resourceType: string
  }): AgentArtifactRecordInputBuilder {
    return this.with(input)
  }

  label(label: string | null): AgentArtifactRecordInputBuilder {
    return this.with({ label })
  }

  build(): CreateAgentArtifactRecordInput {
    return buildCreateAgentArtifactRecordInput(this.value)
  }
}

export function agentProfileRecordInputBuilder(
  overrides: Partial<CreateAgentProfileRecordInput> = {}
): AgentProfileRecordInputBuilder {
  return AgentProfileRecordInputBuilder.create(overrides)
}

export function agentRunRecordInputBuilder(
  overrides: Partial<CreateAgentRunRecordInput> = {}
): AgentRunRecordInputBuilder {
  return AgentRunRecordInputBuilder.create(overrides)
}

export function agentPermissionSnapshotRecordInputBuilder(
  overrides: Partial<CreateAgentPermissionSnapshotRecordInput> = {}
): AgentPermissionSnapshotRecordInputBuilder {
  return AgentPermissionSnapshotRecordInputBuilder.create(overrides)
}

export function agentRunStepRecordInputBuilder(
  overrides: Partial<CreateAgentRunStepRecordInput> = {}
): AgentRunStepRecordInputBuilder {
  return AgentRunStepRecordInputBuilder.create(overrides)
}

export function agentToolInvocationRecordInputBuilder(
  overrides: Partial<CreateAgentToolInvocationRecordInput> = {}
): AgentToolInvocationRecordInputBuilder {
  return AgentToolInvocationRecordInputBuilder.create(overrides)
}

export function agentApprovalRequestRecordInputBuilder(
  overrides: Partial<CreateAgentApprovalRequestRecordInput> = {}
): AgentApprovalRequestRecordInputBuilder {
  return AgentApprovalRequestRecordInputBuilder.create(overrides)
}

export function agentArtifactRecordInputBuilder(
  overrides: Partial<CreateAgentArtifactRecordInput> = {}
): AgentArtifactRecordInputBuilder {
  return AgentArtifactRecordInputBuilder.create(overrides)
}
