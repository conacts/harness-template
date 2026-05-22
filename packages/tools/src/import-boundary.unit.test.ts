import { describe, expect, it, vi } from "vitest"
import { readdirSync, readFileSync, statSync } from "node:fs"
import { extname, join, relative } from "node:path"
import { fileURLToPath } from "node:url"

const toolsSourceDirectory = fileURLToPath(new URL(".", import.meta.url))

describe("tools import boundaries", () => {
  it("keeps root imports free of AI SDK runtime adapters", async () => {
    vi.resetModules()
    vi.doMock("ai", () => {
      throw new Error("Root @repo/tools imports must not load the AI SDK runtime adapter.")
    })
    vi.doMock("@repo/ai", () => {
      throw new Error("Root @repo/tools imports must not load @repo/ai.")
    })
    vi.doMock("@repo/chat", () => {
      throw new Error("Root @repo/tools imports must not load @repo/chat.")
    })
    vi.doMock("@repo/agents", () => {
      throw new Error("Root @repo/tools imports must not load @repo/agents.")
    })

    const root = await import("@repo/tools")

    expect(root.createToolsService).toEqual(expect.any(Function))
    expect(root.defineTool).toEqual(expect.any(Function))
    expect("toAiSdkTool" in root).toBe(false)
    expect("toAiSdkTools" in root).toBe(false)
  })

  it("keeps AI SDK runtime imports isolated to @repo/tools/ai-sdk", () => {
    const offenders = collectProductionTypeScriptFiles(toolsSourceDirectory)
      .filter((file) => relative(toolsSourceDirectory, file) !== "ai-sdk.ts")
      .filter((file) => hasRuntimeAiSdkImport(readFileSync(file, "utf8")))
      .map((file) => relative(toolsSourceDirectory, file))

    expect(offenders).toEqual([])
  })

  it("keeps tools independent from AI, chat, and agents packages", () => {
    const offenders = collectProductionTypeScriptFiles(toolsSourceDirectory)
      .filter((file) =>
        hasForbiddenImport(readFileSync(file, "utf8"), [
          "@repo/ai",
          "@repo/chat",
          "@repo/agents",
          "chat",
          "chat/ai",
          "@chat-adapter/state-memory",
          "@ai-sdk/workflow",
        ])
      )
      .map((file) => relative(toolsSourceDirectory, file))

    expect(offenders).toEqual([])
  })
})

function collectProductionTypeScriptFiles(directory: string): string[] {
  const files: string[] = []

  for (const entry of readdirSync(directory)) {
    const absolutePath = join(directory, entry)
    const stat = statSync(absolutePath)

    if (stat.isDirectory()) {
      files.push(...collectProductionTypeScriptFiles(absolutePath))
      continue
    }

    if (
      extname(absolutePath) === ".ts" &&
      !absolutePath.endsWith(".unit.test.ts") &&
      !absolutePath.endsWith(".int.test.ts")
    ) {
      files.push(absolutePath)
    }
  }

  return files
}

function hasRuntimeAiSdkImport(source: string): boolean {
  for (const declaration of source.matchAll(/import\s+[\s\S]*?\s+from\s+["']([^"']+)["']/g)) {
    const importedModule = declaration[1]
    const importStatement = declaration[0]

    if (
      importedModule &&
      (importedModule === "ai" || importedModule.startsWith("@ai-sdk/")) &&
      !/^import\s+type\b/.test(importStatement)
    ) {
      return true
    }
  }

  return /import\s*\(\s*["']ai["']\s*\)/.test(source) || /import\s*\(\s*["']@ai-sdk\//.test(source)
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
