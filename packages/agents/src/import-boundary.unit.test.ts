import { describe, expect, it, vi } from "vitest"
import { readdirSync, readFileSync, statSync } from "node:fs"
import { extname, join, relative } from "node:path"
import { fileURLToPath } from "node:url"

const agentsSourceDirectory = fileURLToPath(new URL(".", import.meta.url))
const importBoundaryTimeoutMs = 45_000

describe("agents import boundaries", () => {
  it(
    "keeps root imports free of AI SDK runtime adapters",
    async () => {
      vi.resetModules()
      vi.doMock("ai", () => {
        throw new Error("Root @repo/agents imports must not load the AI SDK directly.")
      })
      vi.doMock("@ai-sdk/workflow", () => {
        throw new Error("Root @repo/agents imports must not load the AI SDK workflow runtime.")
      })
      vi.doMock("chat", () => {
        throw new Error("Root @repo/agents imports must not load the Vercel Chat SDK.")
      })
      vi.doMock("chat/ai", () => {
        throw new Error("Root @repo/agents imports must not load Chat SDK AI helpers.")
      })
      vi.doMock("@repo/chat", () => {
        throw new Error("Root @repo/agents imports must not load @repo/chat.")
      })
      vi.doMock("@repo/ai", () => {
        throw new Error("Root @repo/agents imports must not load @repo/ai.")
      })

      const root = await import("@repo/agents")

      expect(root.createAgentsService).toEqual(expect.any(Function))
      expect(root.createAgentRunId).toEqual(expect.any(Function))
      expect(root.executeAgentToolEffect).toEqual(expect.any(Function))
      expect("createAgentWorkflowAgent" in root).toBe(false)
      expect("createAgentAiSdkTool" in root).toBe(false)
      expect("streamAgentWorkflowEffect" in root).toBe(false)
    },
    importBoundaryTimeoutMs
  )

  it("keeps raw AI SDK imports out of the agents ledger", () => {
    const offenders = collectTypeScriptFiles(agentsSourceDirectory)
      .filter((file) => !relative(agentsSourceDirectory, file).startsWith("sdk/"))
      .filter((file) => hasRawAiSdkImport(readFileSync(file, "utf8")))
      .map((file) => relative(agentsSourceDirectory, file))

    expect(offenders).toEqual([])
  })

  it("keeps agents ledger files independent from chat and AI packages", () => {
    const offenders = collectTypeScriptFiles(agentsSourceDirectory)
      .filter((file) => !relative(agentsSourceDirectory, file).startsWith("sdk/"))
      .filter((file) =>
        hasForbiddenImport(readFileSync(file, "utf8"), [
          "@repo/chat",
          "@repo/ai",
          "chat",
          "chat/ai",
          "@chat-adapter/state-memory",
        ])
      )
      .map((file) => relative(agentsSourceDirectory, file))

    expect(offenders).toEqual([])
  })
})

function collectTypeScriptFiles(directory: string): string[] {
  const files: string[] = []

  for (const entry of readdirSync(directory)) {
    const absolutePath = join(directory, entry)
    const stat = statSync(absolutePath)

    if (stat.isDirectory()) {
      files.push(...collectTypeScriptFiles(absolutePath))
      continue
    }

    if (extname(absolutePath) === ".ts") {
      files.push(absolutePath)
    }
  }

  return files
}

function hasRawAiSdkImport(source: string): boolean {
  return (
    /from\s+["']ai["']/.test(source) ||
    /import\s*\(\s*["']ai["']\s*\)/.test(source) ||
    /from\s+["']@ai-sdk\//.test(source) ||
    /import\s*\(\s*["']@ai-sdk\//.test(source)
  )
}

function hasForbiddenImport(source: string, modules: readonly string[]): boolean {
  return modules.some((moduleName) => {
    const escapedModule = escapeRegExp(moduleName)
    const importPattern = new RegExp(
      String.raw`from\s+["']${escapedModule}(?:/[^"']*)?["']|import\s*\(\s*["']${escapedModule}(?:/[^"']*)?["']\s*\)`
    )

    return importPattern.test(source)
  })
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}
