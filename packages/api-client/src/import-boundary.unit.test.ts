import { readdirSync, readFileSync, statSync } from "node:fs"
import { extname, join, relative } from "node:path"
import { fileURLToPath } from "node:url"

import { describe, expect, it, vi } from "vitest"

const packageDirectory = fileURLToPath(new URL("..", import.meta.url))
const sourceDirectory = fileURLToPath(new URL(".", import.meta.url))

describe("API client import boundaries", () => {
  it("keeps the API server at the source-generation development boundary", () => {
    const manifest = readPackageManifest()
    const generatorSource = readFileSync(
      join(packageDirectory, "scripts", "generate-openapi.ts"),
      "utf8"
    )

    expect(manifest.dependencies?.["@repo/api"]).toBeUndefined()
    expect(manifest.devDependencies?.["@repo/api"]).toBe("workspace:*")
    expect(collectImportSpecifiers(generatorSource)).toContain("@repo/api")
  })

  it("keeps public source entries free of the API server package", () => {
    const offenders = collectTypeScriptFiles(sourceDirectory)
      .filter((file) => !file.endsWith(".test.ts"))
      .filter((file) => collectImportSpecifiers(readFileSync(file, "utf8")).some(isApiServerImport))
      .map((file) => relative(sourceDirectory, file))

    expect(offenders).toEqual([])
  })

  it("loads every public source entry without loading the API server", async () => {
    vi.resetModules()
    vi.doMock("@repo/api", () => {
      throw new Error("Public @repo/api-client imports must not load @repo/api.")
    })

    const root = await import("@repo/api-client")
    const client = await import("@repo/api-client/client")
    const runtime = await import("@repo/api-client/runtime")

    expect(root.createApiOperationsClient).toEqual(expect.any(Function))
    expect(client.createApiOperationsClient).toEqual(expect.any(Function))
    expect(runtime.buildApiClientUrl("https://api.example.test", "/health")).toBe(
      "https://api.example.test/health"
    )
  })
})

type PackageManifest = {
  readonly dependencies?: Readonly<Record<string, string>>
  readonly devDependencies?: Readonly<Record<string, string>>
}

function readPackageManifest(): PackageManifest {
  const parsed: unknown = JSON.parse(readFileSync(join(packageDirectory, "package.json"), "utf8"))

  if (!isPackageManifest(parsed)) {
    throw new Error("Invalid packages/api-client/package.json dependency shape.")
  }

  return parsed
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

function isApiServerImport(specifier: string): boolean {
  return specifier === "@repo/api" || specifier.startsWith("@repo/api/")
}

function isPackageManifest(value: unknown): value is PackageManifest {
  if (!isUnknownRecord(value)) {
    return false
  }

  return isOptionalStringRecord(value.dependencies) && isOptionalStringRecord(value.devDependencies)
}

function isOptionalStringRecord(
  value: unknown
): value is Readonly<Record<string, string>> | undefined {
  return (
    value === undefined ||
    (isUnknownRecord(value) && Object.values(value).every((entry) => typeof entry === "string"))
  )
}

function isUnknownRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
