import { readdirSync, readFileSync, statSync } from "node:fs"
import { extname, join, relative } from "node:path"
import { fileURLToPath } from "node:url"

import { describe, expect, it, vi } from "vitest"

const evidenceSourceDirectory = fileURLToPath(new URL(".", import.meta.url))
const importBoundaryTimeoutMs = 45_000

describe("evidence import boundaries", () => {
  it(
    "keeps root imports free of app, process, and provider runtimes",
    async () => {
      vi.resetModules()
      for (const moduleName of forbiddenRuntimeModules) {
        vi.doMock(moduleName, () => {
          throw new Error(`Root @repo/evidence imports must not load ${moduleName}.`)
        })
      }

      const root = await import("@repo/evidence")

      expect(root.createEvidenceService).toEqual(expect.any(Function))
      expect(root.createEvidenceClaimId).toEqual(expect.any(Function))
      expect(root.createEvidenceCitationId).toEqual(expect.any(Function))
      expect(root.createDefaultEvidenceRepositoryEffect).toEqual(expect.any(Function))
    },
    importBoundaryTimeoutMs
  )

  it("keeps evidence source free of raw environment access", () => {
    const offenders = collectBoundaryCheckedFiles(evidenceSourceDirectory)
      .filter((file) => hasRawProcessEnvAccess(readFileSync(file, "utf8")))
      .map((file) => relative(evidenceSourceDirectory, file))

    expect(offenders).toEqual([])
  })

  it("keeps evidence source independent from app and API packages", () => {
    const offenders = collectBoundaryCheckedFiles(evidenceSourceDirectory)
      .filter((file) =>
        collectImportSpecifiers(readFileSync(file, "utf8")).some(isForbiddenAppImport)
      )
      .map((file) => relative(evidenceSourceDirectory, file))

    expect(offenders).toEqual([])
  })

  it("keeps provider and AI runtime imports out of evidence source", () => {
    const offenders = collectBoundaryCheckedFiles(evidenceSourceDirectory)
      .filter((file) =>
        collectImportSpecifiers(readFileSync(file, "utf8")).some(isForbiddenProviderImport)
      )
      .map((file) => relative(evidenceSourceDirectory, file))

    expect(offenders).toEqual([])
  })

  it("keeps the root Documents barrel out of evidence source", () => {
    const offenders = collectBoundaryCheckedFiles(evidenceSourceDirectory)
      .filter((file) =>
        collectImportSpecifiers(readFileSync(file, "utf8")).includes("@repo/documents")
      )
      .map((file) => relative(evidenceSourceDirectory, file))

    expect(offenders).toEqual([])
  })
})

const forbiddenRuntimeModules = [
  "@repo/api",
  "@repo/api-client",
  "@repo/ai",
  "@repo/agents",
  "@repo/chat",
  "@repo/documents",
  "@repo/email",
  "@repo/payments",
  "@repo/storage",
  "@repo/tools",
  "@repo/db/client",
  "ai",
  "@ai-sdk/workflow",
  "chat",
  "chat/ai",
  "@chat-adapter/state-memory",
  "@vercel/blob",
  "@vercel/oidc",
  "resend",
  "stripe",
] as const

const forbiddenProviderPrefixes = ["@ai-sdk/", "@chat-adapter/", "@vercel/", "chat/"] as const

const forbiddenProviderPackages = [
  "@repo/ai",
  "@repo/agents",
  "@repo/chat",
  "@repo/email",
  "@repo/payments",
  "@repo/storage",
  "@repo/tools",
  "ai",
  "chat",
  "resend",
  "stripe",
] as const

const forbiddenAppPackages = ["@repo/api", "@repo/api-client"] as const

function collectBoundaryCheckedFiles(directory: string): string[] {
  return collectTypeScriptFiles(directory).filter((file) => {
    const relativePath = relative(evidenceSourceDirectory, file)

    return !relativePath.endsWith(".test.ts")
  })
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

function collectImportSpecifiers(source: string): string[] {
  const specifiers: string[] = []
  const importPattern = /(?:from\s+["']([^"']+)["']|import\s*\(\s*["']([^"']+)["']\s*\))/g
  let match = importPattern.exec(source)

  while (match) {
    const specifier = match[1] ?? match[2]

    if (specifier !== undefined && specifier.length > 0) {
      specifiers.push(specifier)
    }

    match = importPattern.exec(source)
  }

  return specifiers
}

function hasRawProcessEnvAccess(source: string): boolean {
  return /process\.env(?:\.|\[)/.test(source)
}

function isForbiddenAppImport(specifier: string): boolean {
  return (
    isPackageOrSubpath(specifier, forbiddenAppPackages) ||
    specifier.startsWith("apps/") ||
    specifier.includes("/apps/")
  )
}

function isForbiddenProviderImport(specifier: string): boolean {
  return (
    isPackageOrSubpath(specifier, forbiddenProviderPackages) ||
    forbiddenProviderPrefixes.some((prefix) => specifier.startsWith(prefix))
  )
}

function isPackageOrSubpath(specifier: string, packages: readonly string[]): boolean {
  return packages.some(
    (packageName) => specifier === packageName || specifier.startsWith(`${packageName}/`)
  )
}
