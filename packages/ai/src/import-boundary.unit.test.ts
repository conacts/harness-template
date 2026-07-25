import { Effect } from "effect"
import { describe, expect, it, vi } from "vitest"
import { readdirSync, readFileSync, statSync } from "node:fs"
import { extname, join, relative } from "node:path"
import { fileURLToPath } from "node:url"

import { createAuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"

const aiSourceDirectory = fileURLToPath(new URL(".", import.meta.url))
const testDate = new Date("2026-01-01T00:00:00.000Z")

describe("ai import boundaries", () => {
  it("keeps root imports free of the live Vercel AI Gateway adapter", async () => {
    vi.resetModules()
    vi.doMock("ai", () => {
      throw new Error("Root @repo/ai imports must not load the live AI SDK adapter.")
    })
    vi.doMock("chat", () => {
      throw new Error("Root @repo/ai imports must not load the Vercel Chat SDK.")
    })
    vi.doMock("chat/ai", () => {
      throw new Error("Root @repo/ai imports must not load Chat SDK AI helpers.")
    })
    vi.doMock("@repo/chat", () => {
      throw new Error("Root @repo/ai imports must not load @repo/chat.")
    })
    vi.doMock("@repo/agents", () => {
      throw new Error("Root @repo/ai imports must not load @repo/agents.")
    })
    vi.doMock("@repo/tools", () => {
      throw new Error("Root @repo/ai imports must not load @repo/tools.")
    })

    const root = await import("@repo/ai")

    expect(root.createAiService).toEqual(expect.any(Function))
    expect(root.createAiEnv).toEqual(expect.any(Function))
    expect("createVercelAiGatewayProvider" in root).toBe(false)
  })

  it("runs the default fake service without loading the live Vercel AI Gateway adapter", async () => {
    vi.resetModules()
    vi.doMock("ai", () => {
      throw new Error("Fake @repo/ai service usage must not load the live AI SDK adapter.")
    })
    vi.doMock("chat", () => {
      throw new Error("Fake @repo/ai service usage must not load the Vercel Chat SDK.")
    })
    vi.doMock("chat/ai", () => {
      throw new Error("Fake @repo/ai service usage must not load Chat SDK AI helpers.")
    })
    vi.doMock("@repo/chat", () => {
      throw new Error("Fake @repo/ai service usage must not load @repo/chat.")
    })
    vi.doMock("@repo/agents", () => {
      throw new Error("Fake @repo/ai service usage must not load @repo/agents.")
    })
    vi.doMock("@repo/tools", () => {
      throw new Error("Fake @repo/ai service usage must not load @repo/tools.")
    })

    const ai = await import("@repo/ai")
    const testing = await import("@repo/ai/testing")
    const repository = testing.createMemoryAiGenerationRepository({
      now: () => testDate,
    })
    const service = ai.createAiService({
      aiEnv: ai.createAiEnv({
        AI_MODE: "fake",
        AI_MODEL_PROFILE: "default",
      }),
      audit: createTestAuditService(),
      createGenerationId: () => "ai_gen_import_boundary",
      getRepository: () => repository,
      now: () => testDate,
      persistenceMode: "direct",
    })
    const result = await Effect.runPromise(
      service.generateTextEffect({
        authorization: testing.createAiAuthorization("org_1"),
        organizationId: "org_1",
        prompt: "Generate a deterministic response.",
      })
    )

    expect(result.generation.provider).toBe("fake")
    expect(result.generation.status).toBe("completed")
    expect(repository.listGenerations()).toHaveLength(1)
  })

  it("keeps raw AI SDK imports isolated to the live Gateway adapter", () => {
    const offenders = collectTypeScriptFiles(aiSourceDirectory)
      .filter((file) => relative(aiSourceDirectory, file) !== "providers/vercel-gateway.ts")
      .filter((file) => hasRawAiSdkImport(readFileSync(file, "utf8")))
      .map((file) => relative(aiSourceDirectory, file))

    expect(offenders).toEqual([])
  })

  it("keeps AI core independent from chat, agents, and tools packages", () => {
    const offenders = collectTypeScriptFiles(aiSourceDirectory)
      .filter((file) =>
        hasForbiddenImport(readFileSync(file, "utf8"), [
          "@repo/chat",
          "@repo/agents",
          "@repo/tools",
          "chat",
          "chat/ai",
          "@chat-adapter/state-memory",
          "@ai-sdk/workflow",
        ])
      )
      .map((file) => relative(aiSourceDirectory, file))

    expect(offenders).toEqual([])
  })
})

function createTestAuditService() {
  const repository = createMemoryAuditEventRepository({
    now: () => testDate,
  })

  return createAuditService({
    createId: createSequenceIdFactory("audit_ai_boundary"),
    getRepository: () => repository,
    now: () => testDate,
  })
}

function createSequenceIdFactory(prefix: string) {
  let sequence = 0

  return () => {
    sequence += 1

    return `${prefix}_${sequence}`
  }
}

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
