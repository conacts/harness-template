import { exportToolSurfaceIds } from "@repo/exports"
import { workspaceToolSurfaceIds } from "@repo/workspaces"

export const agentRuntimeFlowIds = [
  "document.parse-and-summarize",
  "evidence.check-support",
  "export.draft-markdown",
  "workspace.daily-digest",
] as const

export type AgentRuntimeFlowId = (typeof agentRuntimeFlowIds)[number]

export type AgentRuntimeFlowProfileInput = {
  readonly defaultModelProfile: string
  readonly description: string
  readonly instructionsVersion: string
  readonly metadataJson: Readonly<Record<string, unknown>>
  readonly name: string
  readonly slug: string
}

export type AgentRuntimeFlowRunDefaults = {
  readonly allowedToolIds: readonly string[]
  readonly approvalPolicyJson: Readonly<Record<string, unknown>>
  readonly budgetJson: Readonly<Record<string, unknown>>
  readonly modelProfile: string
  readonly permissions: readonly string[]
  readonly policyJson: Readonly<Record<string, unknown>>
}

export type AgentRuntimeFlowDefinition = {
  readonly allowedToolIds: readonly string[]
  readonly id: AgentRuntimeFlowId
  readonly objectiveHint: string
  readonly permissions: readonly string[]
  readonly profile: Omit<AgentRuntimeFlowProfileInput, "metadataJson">
  readonly version: string
}

const workspaceReadPermission = "workspace:read"
const exportCreatePermission = "export_artifact:create"

export const agentRuntimeFlowDefinitions = [
  {
    allowedToolIds: [workspaceToolSurfaceIds.getWorkspace],
    id: "document.parse-and-summarize",
    objectiveHint: "Parse the selected document and summarize the important findings.",
    permissions: [workspaceReadPermission],
    profile: {
      defaultModelProfile: "default",
      description: "Parse a document into durable notes and produce a concise summary.",
      instructionsVersion: "document.parse-and-summarize.v1",
      name: "Document Parse and Summarize",
      slug: "document-parse-and-summarize",
    },
    version: "v1",
  },
  {
    allowedToolIds: [workspaceToolSurfaceIds.getWorkspace],
    id: "evidence.check-support",
    objectiveHint: "Check whether cited evidence supports the selected claim.",
    permissions: [workspaceReadPermission],
    profile: {
      defaultModelProfile: "default",
      description: "Check claim support against available evidence and highlight gaps.",
      instructionsVersion: "evidence.check-support.v1",
      name: "Evidence Check Support",
      slug: "evidence-check-support",
    },
    version: "v1",
  },
  {
    allowedToolIds: [
      workspaceToolSurfaceIds.getWorkspace,
      exportToolSurfaceIds.createMarkdownExport,
    ],
    id: "export.draft-markdown",
    objectiveHint: "Draft a Markdown export artifact from prepared product content.",
    permissions: [workspaceReadPermission, exportCreatePermission],
    profile: {
      defaultModelProfile: "default",
      description: "Draft and store a Markdown export from prepared product content.",
      instructionsVersion: "export.draft-markdown.v1",
      name: "Export Draft Markdown",
      slug: "export-draft-markdown",
    },
    version: "v1",
  },
  {
    allowedToolIds: [
      workspaceToolSurfaceIds.getWorkspace,
      exportToolSurfaceIds.createMarkdownExport,
    ],
    id: "workspace.daily-digest",
    objectiveHint: "Create a concise daily workspace digest and draft it as Markdown.",
    permissions: [workspaceReadPermission, exportCreatePermission],
    profile: {
      defaultModelProfile: "default",
      description: "Summarize important workspace activity into a daily Markdown digest.",
      instructionsVersion: "workspace.daily-digest.v1",
      name: "Workspace Daily Digest",
      slug: "workspace-daily-digest",
    },
    version: "v1",
  },
] as const satisfies readonly AgentRuntimeFlowDefinition[]

const agentRuntimeFlowDefinitionsById = new Map<string, AgentRuntimeFlowDefinition>(
  agentRuntimeFlowDefinitions.map((definition) => [definition.id, definition])
)

export function listAgentRuntimeFlowDefinitions(): readonly AgentRuntimeFlowDefinition[] {
  return agentRuntimeFlowDefinitions
}

export function getAgentRuntimeFlowDefinition(
  flowId: AgentRuntimeFlowId
): AgentRuntimeFlowDefinition {
  const definition = findAgentRuntimeFlowDefinition(flowId)

  if (!definition) {
    throw new AgentRuntimeFlowNotFoundError(flowId)
  }

  return definition
}

export function findAgentRuntimeFlowDefinition(flowId: string): AgentRuntimeFlowDefinition | null {
  const definition = agentRuntimeFlowDefinitionsById.get(flowId)

  return definition ?? null
}

export function isAgentRuntimeFlowId(flowId: string): flowId is AgentRuntimeFlowId {
  return agentRuntimeFlowDefinitionsById.has(flowId)
}

export function createAgentRuntimeFlowProfileInput(
  definition: AgentRuntimeFlowDefinition
): AgentRuntimeFlowProfileInput {
  return {
    ...definition.profile,
    metadataJson: {
      agentFlowId: definition.id,
      agentFlowVersion: definition.version,
      allowedToolIds: [...definition.allowedToolIds],
      objectiveHint: definition.objectiveHint,
      permissions: [...definition.permissions],
      runtimeRegistry: "@repo/agent-runtime-tools",
    },
  }
}

export function createAgentRuntimeFlowRunDefaults(
  definition: AgentRuntimeFlowDefinition
): AgentRuntimeFlowRunDefaults {
  return {
    allowedToolIds: [...definition.allowedToolIds],
    approvalPolicyJson: {
      flowId: definition.id,
      flowVersion: definition.version,
    },
    budgetJson: {
      flowId: definition.id,
      flowVersion: definition.version,
    },
    modelProfile: definition.profile.defaultModelProfile,
    permissions: [...definition.permissions],
    policyJson: {
      flowId: definition.id,
      flowVersion: definition.version,
    },
  }
}

export class AgentRuntimeFlowNotFoundError extends Error {
  constructor(flowId: string) {
    super(`Unknown agent runtime flow: ${flowId}.`)
    this.name = "AgentRuntimeFlowNotFoundError"
  }
}
