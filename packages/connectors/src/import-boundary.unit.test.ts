import { readdirSync, readFileSync, statSync } from "node:fs"
import { extname, join, relative } from "node:path"
import { fileURLToPath } from "node:url"

import { describe, expect, it, vi } from "vitest"

const connectorsSourceDirectory = fileURLToPath(new URL(".", import.meta.url))
const importBoundaryTimeoutMs = 45_000

describe("connectors import boundaries", () => {
  it(
    "keeps root imports free of app, live-provider, and materialization runtimes",
    async () => {
      vi.resetModules()
      for (const moduleName of forbiddenRuntimeModules) {
        vi.doMock(moduleName, () => {
          throw new Error(`Root @repo/connectors imports must not load ${moduleName}.`)
        })
      }

      const root = await import("@repo/connectors")

      expect(root.createConnectorsService).toEqual(expect.any(Function))
      expect(root.createDefaultConnectorsRepositoryEffect).toEqual(expect.any(Function))
    },
    importBoundaryTimeoutMs
  )

  it("keeps connector source free of raw environment access", () => {
    const offenders = collectBoundaryCheckedFiles(connectorsSourceDirectory)
      .filter((file) => /process\.env(?:\.|\[)/.test(readFileSync(file, "utf8")))
      .map((file) => relative(connectorsSourceDirectory, file))

    expect(offenders).toEqual([])
  })

  it("keeps provider adapters free of materialization and app runtimes", () => {
    const providerDirectory = join(connectorsSourceDirectory, "providers")
    const offenders = collectBoundaryCheckedFiles(providerDirectory)
      .filter((file) =>
        collectImportSpecifiers(readFileSync(file, "utf8")).some(isForbiddenCoreImport)
      )
      .map((file) => relative(connectorsSourceDirectory, file))

    expect(offenders).toEqual([])
  })
})

const forbiddenRuntimeModules = [
  "@repo/api",
  "@repo/api-client",
  "@repo/documents",
  "@repo/evidence",
  "@repo/storage",
  "@repo/tools",
  "@vercel/blob",
  "googleapis",
] as const

const forbiddenCorePackages = [
  "@repo/api",
  "@repo/api-client",
  "@repo/documents",
  "@repo/evidence",
  "@repo/storage",
  "@repo/tools",
  "@vercel/blob",
  "googleapis",
] as const

function collectBoundaryCheckedFiles(directory: string): string[] {
  return collectTypeScriptFiles(directory).filter((file) => {
    const relativePath = relative(connectorsSourceDirectory, file)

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

function isForbiddenCoreImport(specifier: string): boolean {
  return forbiddenCorePackages.some(
    (packageName) => specifier === packageName || specifier.startsWith(`${packageName}/`)
  )
}
