import { Effect } from "effect"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  agentRuntimeFlowIds,
  agentRuntimeToolsPackageStatus,
  createAgentRuntimeFlowProfileInput,
  createAgentRuntimeFlowRunDefaults,
  createAgentRuntimeProductToolDefinitions,
  createAgentRuntimeProductToolsService,
  createAgentRuntimeToolsService,
  findAgentRuntimeFlowDefinition,
  getAgentRuntimeFlowDefinition,
  isAgentRuntimeFlowId,
  listAgentRuntimeFlowDefinitions,
} from "./index.js"

describe("@repo/agent-runtime-tools", () => {
  afterEach(() => {
    vi.doUnmock("@repo/tools/testing")
    vi.resetModules()
  })

  it("declares its package status", () => {
    expect(agentRuntimeToolsPackageStatus).toBe("incubator")
  })

  it("registers shared product tools", async () => {
    const service = createAgentRuntimeProductToolsService()
    const descriptors = await Effect.runPromise(service.listToolsEffect())

    expect(descriptors.map((tool) => tool.id).sort()).toEqual([
      "exports.create_markdown",
      "workspaces.get",
    ])
  })

  it("exposes shared product tool definitions for AI SDK runtimes", () => {
    const definitions = createAgentRuntimeProductToolDefinitions()

    expect(definitions.map((tool) => tool.id).sort()).toEqual([
      "exports.create_markdown",
      "workspaces.get",
    ])
    expect(definitions.every((tool) => tool.inputSchema !== undefined)).toBe(true)
    expect(definitions.every((tool) => tool.outputSchema !== undefined)).toBe(true)
  })

  it("keeps harness dev tools behind the explicit include flag", async () => {
    vi.doMock("@repo/tools/testing", () => {
      throw new Error("Harness dev tools should not load when disabled.")
    })

    const service = await createAgentRuntimeToolsService({
      includeHarnessDevTools: false,
    })
    const descriptors = await Effect.runPromise(service.listToolsEffect())

    expect(descriptors.map((tool) => tool.id).sort()).toEqual([
      "exports.create_markdown",
      "workspaces.get",
    ])
  })

  it("can include local harness dev tools", async () => {
    const service = await createAgentRuntimeToolsService({
      includeHarnessDevTools: true,
    })
    const descriptors = await Effect.runPromise(service.listToolsEffect())

    expect(descriptors.map((tool) => tool.id).sort()).toEqual([
      "exports.create_markdown",
      "harness.echo",
      "workspaces.get",
    ])
  })

  it("defines named product flows as profile and run defaults", () => {
    expect(listAgentRuntimeFlowDefinitions().map((flow) => flow.id)).toEqual([
      "document.parse-and-summarize",
      "evidence.check-support",
      "export.draft-markdown",
      "workspace.daily-digest",
    ])

    const flow = getAgentRuntimeFlowDefinition("export.draft-markdown")
    const profileInput = createAgentRuntimeFlowProfileInput(flow)
    const runDefaults = createAgentRuntimeFlowRunDefaults(flow)

    expect(profileInput).toMatchObject({
      defaultModelProfile: "default",
      instructionsVersion: "export.draft-markdown.v1",
      name: "Export Draft Markdown",
      slug: "export-draft-markdown",
    })
    expect(profileInput.metadataJson).toMatchObject({
      agentFlowId: "export.draft-markdown",
      allowedToolIds: ["workspaces.get", "exports.create_markdown"],
      runtimeRegistry: "@repo/agent-runtime-tools",
    })
    expect(runDefaults).toMatchObject({
      allowedToolIds: ["workspaces.get", "exports.create_markdown"],
      modelProfile: "default",
      permissions: ["workspace:read", "export_artifact:create"],
    })
  })

  it("keeps flow tool allowlists inside the shared product registry", () => {
    const registeredToolIds = new Set(
      createAgentRuntimeProductToolDefinitions().map((tool) => tool.id)
    )
    const flowSlugs = new Set<string>()

    for (const flowId of agentRuntimeFlowIds) {
      const flow = getAgentRuntimeFlowDefinition(flowId)

      expect(flowSlugs.has(flow.profile.slug)).toBe(false)
      flowSlugs.add(flow.profile.slug)
      expect(flow.allowedToolIds.length).toBeGreaterThan(0)
      expect(flow.allowedToolIds.every((toolId) => registeredToolIds.has(toolId))).toBe(true)
    }
  })

  it("parses raw flow ids without widening the public flow union", () => {
    expect(isAgentRuntimeFlowId("workspace.daily-digest")).toBe(true)
    expect(isAgentRuntimeFlowId("workspace.weekly-digest")).toBe(false)
    expect(findAgentRuntimeFlowDefinition("workspace.daily-digest")?.id).toBe(
      "workspace.daily-digest"
    )
    expect(findAgentRuntimeFlowDefinition("workspace.weekly-digest")).toBeNull()
  })
})
