import {
  createExportsService,
  createMarkdownExportToolDefinition,
  type ExportsService,
  type CreateMarkdownExportToolDefinition,
} from "@repo/exports"
import {
  createRegisteredTool,
  createToolsService,
  type RegisteredTool,
  type ToolsService,
} from "@repo/tools"
import {
  createGetWorkspaceToolDefinition,
  createWorkspacesService,
  type GetWorkspaceToolDefinition,
  type WorkspacesService,
} from "@repo/workspaces"

export * from "./flows.js"

export const agentRuntimeToolsPackageStatus = "incubator"

export type AgentRuntimeProductToolServices = {
  readonly exports?: ExportsService
  readonly workspaces?: WorkspacesService
}

export type AgentRuntimeProductToolDefinition =
  | CreateMarkdownExportToolDefinition
  | GetWorkspaceToolDefinition

export type AgentRuntimeProductToolDefinitions = {
  readonly createMarkdownExport: CreateMarkdownExportToolDefinition
  readonly getWorkspace: GetWorkspaceToolDefinition
}

export type CreateAgentRuntimeProductToolsOptions = {
  readonly services?: AgentRuntimeProductToolServices
}

export type CreateAgentRuntimeProductToolsServiceOptions = CreateAgentRuntimeProductToolsOptions & {
  readonly additionalTools?: readonly RegisteredTool[]
  readonly packageName?: string
}

export type CreateAgentRuntimeToolsOptions = CreateAgentRuntimeProductToolsOptions & {
  readonly additionalTools?: readonly RegisteredTool[]
  readonly includeHarnessDevTools?: boolean
}

export type CreateAgentRuntimeToolsServiceOptions = CreateAgentRuntimeToolsOptions & {
  readonly packageName?: string
}

export function createAgentRuntimeProductTools(
  options: CreateAgentRuntimeProductToolsOptions = {}
): readonly RegisteredTool[] {
  const definitions = createAgentRuntimeProductToolDefinitionMap(options)

  return [
    createRegisteredTool(definitions.createMarkdownExport),
    createRegisteredTool(definitions.getWorkspace),
  ]
}

export function createAgentRuntimeProductToolDefinitions(
  options: CreateAgentRuntimeProductToolsOptions = {}
): readonly AgentRuntimeProductToolDefinition[] {
  const definitions = createAgentRuntimeProductToolDefinitionMap(options)

  return [definitions.createMarkdownExport, definitions.getWorkspace]
}

export function createAgentRuntimeProductToolDefinitionMap(
  options: CreateAgentRuntimeProductToolsOptions = {}
): AgentRuntimeProductToolDefinitions {
  const services = options.services ?? {}
  const exportsService = services.exports ?? createExportsService()
  const workspacesService = services.workspaces ?? createWorkspacesService()

  return {
    createMarkdownExport: createMarkdownExportToolDefinition(exportsService),
    getWorkspace: createGetWorkspaceToolDefinition(workspacesService),
  }
}

export function createAgentRuntimeProductToolsService(
  options: CreateAgentRuntimeProductToolsServiceOptions = {}
): ToolsService {
  return createToolsService({
    packageName: options.packageName ?? "@repo/agent-runtime-tools",
    tools: [...createAgentRuntimeProductTools(options), ...(options.additionalTools ?? [])],
  })
}

export async function createAgentRuntimeTools(
  options: CreateAgentRuntimeToolsOptions = {}
): Promise<readonly RegisteredTool[]> {
  const productTools = createAgentRuntimeProductTools(options)
  const harnessDevTools = options.includeHarnessDevTools
    ? await loadHarnessDevTools()
    : ([] as const)

  return [...productTools, ...harnessDevTools, ...(options.additionalTools ?? [])]
}

export async function createAgentRuntimeToolsService(
  options: CreateAgentRuntimeToolsServiceOptions = {}
): Promise<ToolsService> {
  return createToolsService({
    packageName: options.packageName ?? "@repo/agent-runtime-tools",
    tools: await createAgentRuntimeTools(options),
  })
}

async function loadHarnessDevTools(): Promise<readonly RegisteredTool[]> {
  const tools = await import("@repo/tools/testing")

  return tools.createHarnessDevTools()
}
