import { describe, expect, it, vi } from "vitest"
import ts from "typescript"

const toolsSourceDirectory = ts.sys.resolvePath("src")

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
      .filter((file) => relativeSourcePath(file) !== "ai-sdk.ts")
      .filter((file) => hasRuntimeAiSdkImport(readSourceFile(file)))
      .map(relativeSourcePath)

    expect(offenders).toEqual([])
  })

  it("keeps tools independent from AI, chat, and agents packages", () => {
    const offenders = collectProductionTypeScriptFiles(toolsSourceDirectory)
      .filter((file) =>
        hasForbiddenImport(readSourceFile(file), [
          "@repo/ai",
          "@repo/chat",
          "@repo/agents",
          "chat",
          "chat/ai",
          "@chat-adapter/state-memory",
          "@ai-sdk/workflow",
        ])
      )
      .map(relativeSourcePath)

    expect(offenders).toEqual([])
  })
})

function collectProductionTypeScriptFiles(directory: string): string[] {
  return ts.sys
    .readDirectory(directory, [".ts"], undefined, ["**/*.ts"])
    .filter((file) => !file.endsWith(".unit.test.ts") && !file.endsWith(".int.test.ts"))
}

function readSourceFile(file: string): string {
  const source = ts.sys.readFile(file)
  if (source === undefined) {
    throw new Error(`Unable to read tools source file: ${relativeSourcePath(file)}`)
  }

  return source
}

function relativeSourcePath(file: string): string {
  const prefix = `${toolsSourceDirectory}/`
  return file.startsWith(prefix) ? file.slice(prefix.length) : file
}

function hasRuntimeAiSdkImport(source: string): boolean {
  for (const declaration of source.matchAll(/import\s+[\s\S]*?\s+from\s+["']([^"']+)["']/g)) {
    const importedModule = declaration[1]
    const importStatement = declaration[0]

    if (
      importedModule !== undefined &&
      importedModule.length > 0 &&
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
