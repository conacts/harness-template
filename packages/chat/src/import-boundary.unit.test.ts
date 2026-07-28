import { describe, expect, it, vi } from "vitest"
import { readdirSync, readFileSync, statSync } from "node:fs"
import { extname, join, relative } from "node:path"
import { fileURLToPath } from "node:url"

const chatSourceDirectory = fileURLToPath(new URL(".", import.meta.url))
const importBoundaryTimeoutMs = 45_000

describe("chat import boundaries", () => {
  it(
    "keeps root imports free of Chat SDK platform adapters",
    async () => {
      vi.resetModules()
      vi.doMock("ai", () => {
        throw new Error("Root @repo/chat imports must not load AI SDK directly.")
      })
      vi.doMock("chat", () => {
        throw new Error("Root @repo/chat imports must not load the Vercel Chat SDK.")
      })
      vi.doMock("chat/ai", () => {
        throw new Error("Root @repo/chat imports must not load Chat SDK AI helpers.")
      })
      vi.doMock("@chat-adapter/state-memory", () => {
        throw new Error("Root @repo/chat imports must not load the memory state adapter.")
      })
      vi.doMock("@repo/ai", () => {
        throw new Error("Root @repo/chat imports must not load @repo/ai.")
      })
      vi.doMock("@repo/agents", () => {
        throw new Error("Root @repo/chat imports must not load @repo/agents.")
      })
      vi.doMock("@repo/tools", () => {
        throw new Error("Root @repo/chat imports must not load @repo/tools.")
      })
      vi.doMock("@repo/documents", () => {
        throw new Error("Root @repo/chat imports must not load @repo/documents.")
      })
      vi.doMock("@repo/evidence", () => {
        throw new Error("Root @repo/chat imports must not load @repo/evidence.")
      })
      vi.doMock("@repo/storage", () => {
        throw new Error("Root @repo/chat imports must not load @repo/storage.")
      })

      const root = await import("@repo/chat")
      const testing = await import("@repo/chat/testing")

      expect(root.createChatId).toEqual(expect.any(Function))
      expect(root.createChatService).toEqual(expect.any(Function))
      expect(testing.createMemoryChatRepository).toEqual(expect.any(Function))
      expect("createChatSdkEffect" in root).toBe(false)
      expect("createDefaultChatRepositoryEffect" in root).toBe(false)
      expect("createDrizzleChatRepository" in root).toBe(false)
      expect("createOwnerPackageChatLinkedResourceValidator" in root).toBe(false)
    },
    importBoundaryTimeoutMs
  )

  it("keeps raw AI SDK imports out of the chat ledger", () => {
    const offenders = collectTypeScriptFiles(chatSourceDirectory)
      .filter((file) => !relative(chatSourceDirectory, file).startsWith("sdk/"))
      .filter((file) => hasRawAiSdkImport(readFileSync(file, "utf8")))
      .map((file) => relative(chatSourceDirectory, file))

    expect(offenders).toEqual([])
  })

  it("keeps provider and owner packages behind explicit Chat adapter entry points", () => {
    const offenders = collectTypeScriptFiles(chatSourceDirectory)
      .filter((file) => !relative(chatSourceDirectory, file).startsWith("sdk/"))
      .filter((file) => !relative(chatSourceDirectory, file).endsWith(".test.ts"))
      .filter((file) => relative(chatSourceDirectory, file) !== "owner-validation.ts")
      .filter((file) =>
        hasForbiddenImport(readFileSync(file, "utf8"), [
          "@repo/ai",
          "@repo/agents",
          "@repo/documents",
          "@repo/evidence",
          "@repo/storage",
          "@repo/tools",
        ])
      )
      .map((file) => relative(chatSourceDirectory, file))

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
