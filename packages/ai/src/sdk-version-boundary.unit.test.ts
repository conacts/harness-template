import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

const repositoryRoot = fileURLToPath(new URL("../../..", import.meta.url))

describe("AI SDK version boundaries", () => {
  it("keeps Chat SDK runtime dependencies isolated to @repo/chat", () => {
    const chatPackage = readWorkspacePackageJson("chat")
    const aiPackage = readWorkspacePackageJson("ai")
    const agentsPackage = readWorkspacePackageJson("agents")
    const toolsPackage = readWorkspacePackageJson("tools")

    expect(getDependencyVersion(chatPackage, "chat")).toMatch(/^(\^)?4\.34\./)
    expect(getDependencyVersion(chatPackage, "@chat-adapter/state-memory")).toMatch(/^(\^)?4\.34\./)

    expect(getDependencyVersion(aiPackage, "chat")).toBeUndefined()
    expect(getDependencyVersion(agentsPackage, "chat")).toBeUndefined()
    expect(getDependencyVersion(toolsPackage, "chat")).toBeUndefined()
    expect(getDependencyVersion(aiPackage, "@chat-adapter/state-memory")).toBeUndefined()
    expect(getDependencyVersion(agentsPackage, "@chat-adapter/state-memory")).toBeUndefined()
    expect(getDependencyVersion(toolsPackage, "@chat-adapter/state-memory")).toBeUndefined()
  })

  it("keeps stable AI SDK v7 aligned across AI, agents, tools, and chat", () => {
    const aiPackage = readWorkspacePackageJson("ai")
    const agentsPackage = readWorkspacePackageJson("agents")
    const chatPackage = readWorkspacePackageJson("chat")
    const toolsPackage = readWorkspacePackageJson("tools")
    const aiSdkVersion = getRequiredDependencyVersion(aiPackage, "ai")

    expect(aiSdkVersion).toMatch(/^7\./)
    expect(getDependencyVersion(agentsPackage, "ai")).toBe(aiSdkVersion)
    expect(getDependencyVersion(chatPackage, "ai")).toBe(aiSdkVersion)
    expect(getDependencyVersion(toolsPackage, "ai")).toBe(aiSdkVersion)
    expect(getDependencyVersion(agentsPackage, "@ai-sdk/workflow")).toMatch(/^1\./)
  })
})

type PackageJson = {
  readonly dependencies?: {
    readonly [dependencyName: string]: string
  }
  readonly devDependencies?: {
    readonly [dependencyName: string]: string
  }
}

function readWorkspacePackageJson(workspaceName: string): PackageJson {
  const packageJsonPath = join(repositoryRoot, "packages", workspaceName, "package.json")
  const parsed: unknown = JSON.parse(readFileSync(packageJsonPath, "utf8"))

  if (!isPackageJson(parsed)) {
    throw new Error(`Invalid package.json shape for packages/${workspaceName}.`)
  }

  return parsed
}

function getRequiredDependencyVersion(packageJson: PackageJson, dependencyName: string): string {
  const version = getDependencyVersion(packageJson, dependencyName)

  if (version === undefined || version.length === 0) {
    throw new Error(`Missing dependency ${dependencyName}.`)
  }

  return version
}

function getDependencyVersion(
  packageJson: PackageJson,
  dependencyName: string
): string | undefined {
  return packageJson.dependencies?.[dependencyName] ?? packageJson.devDependencies?.[dependencyName]
}

function isPackageJson(value: unknown): value is PackageJson {
  if (!isUnknownRecord(value)) {
    return false
  }

  return isOptionalStringRecord(value.dependencies) && isOptionalStringRecord(value.devDependencies)
}

function isOptionalStringRecord(
  value: unknown
): value is { readonly [key: string]: string } | undefined {
  if (value === undefined) {
    return true
  }

  if (!isUnknownRecord(value)) {
    return false
  }

  return Object.values(value).every((entry) => typeof entry === "string")
}

function isUnknownRecord(value: unknown): value is { readonly [key: string]: unknown } {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
