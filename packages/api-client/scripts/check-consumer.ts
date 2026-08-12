import { execFileSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

import { findDependencyPaths } from "./dependency-graph.js"

const packageDirectory = fileURLToPath(new URL("..", import.meta.url))
const repositoryRoot = fileURLToPath(new URL("../../..", import.meta.url))
const productionEntry = join(packageDirectory, "dist", "src", "index.js")
const tsxLoader = join(packageDirectory, "node_modules", "tsx", "dist", "loader.mjs")

if (!existsSync(productionEntry)) {
  throw new Error("Missing API client build output. Run pnpm --filter @repo/api-client build.")
}

const consumerDirectory = await mkdtemp(join(tmpdir(), "api-client-consumer-"))

try {
  execFileSync(
    "pnpm",
    ["--filter", "@repo/api-client", "deploy", "--prod", "--legacy", consumerDirectory],
    {
      cwd: repositoryRoot,
      stdio: ["ignore", "pipe", "pipe"],
    }
  )

  const manifest = readJsonFile(join(consumerDirectory, "package.json"))
  const runtimeDependencies = readStringRecord(manifest.dependencies)

  if (runtimeDependencies["@repo/api"] !== undefined) {
    throw new Error("The deployed API client still advertises @repo/api at runtime.")
  }

  const deployedApiDirectory = join(consumerDirectory, "node_modules", "@repo", "api")

  if (existsSync(deployedApiDirectory)) {
    throw new Error("The clean API client consumer unexpectedly materialized @repo/api.")
  }

  const productionDependencyGraph = readJsonValue(
    execFileSync(
      "pnpm",
      ["--dir", consumerDirectory, "list", "--prod", "--json", "--depth", "Infinity"],
      {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      }
    )
  )
  const apiServerDependencyPaths = findDependencyPaths(productionDependencyGraph, "@repo/api")

  if (apiServerDependencyPaths.length > 0) {
    throw new Error(
      `The clean API client consumer materialized @repo/api in its production dependency graph: ${apiServerDependencyPaths.join(", ")}`
    )
  }

  const probeSource = `
    void (async () => {
      const root = await import("@repo/api-client")
      const client = await import("@repo/api-client/client")
      const runtime = await import("@repo/api-client/runtime")
      const operationClient = client.createApiOperationsClient({
        baseUrl: "https://api.example.test",
      })
      const target = runtime.buildApiClientUrl("https://api.example.test", "/health")

      process.stdout.write(JSON.stringify({
        agentsListMethod: typeof operationClient.agents.listRunsEffect,
        rootClient: typeof root.createApiOperationsClient,
        clientMethod: typeof operationClient.workspaces.list,
        runtimeTarget: target,
      }))
    })()
  `
  const sourceProbe = readJson(
    execFileSync(process.execPath, ["--import", tsxLoader, "--eval", probeSource], {
      cwd: consumerDirectory,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    })
  )
  const productionProbe = readJson(
    execFileSync(
      process.execPath,
      ["--conditions=production", "--input-type=module", "--eval", probeSource],
      {
        cwd: consumerDirectory,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      }
    )
  )

  const probes: readonly (readonly [string, Readonly<Record<string, unknown>>])[] = [
    ["source", sourceProbe],
    ["production", productionProbe],
  ]

  for (const [mode, probe] of probes) {
    if (
      probe.rootClient !== "function" ||
      probe.agentsListMethod !== "function" ||
      probe.clientMethod !== "function" ||
      probe.runtimeTarget !== "https://api.example.test/health"
    ) {
      throw new Error(`Unexpected API client ${mode} probe result: ${JSON.stringify(probe)}`)
    }
  }

  process.stdout.write(
    `${JSON.stringify({
      apiServerMaterialized: false,
      modes: ["source", "production"],
      ok: true,
      runtimeDependencies: Object.keys(runtimeDependencies).sort(),
      target: productionProbe.runtimeTarget,
    })}\n`
  )
} finally {
  await rm(consumerDirectory, {
    force: true,
    recursive: true,
  })
}

function readJsonFile(path: string): Readonly<Record<string, unknown>> {
  return readJson(readFileSync(path, "utf8"))
}

function readJson(source: string): Readonly<Record<string, unknown>> {
  const parsed = readJsonValue(source)

  if (!isUnknownRecord(parsed)) {
    throw new Error("Expected a JSON object.")
  }

  return parsed
}

function readJsonValue(source: string): unknown {
  return JSON.parse(source)
}

function readStringRecord(value: unknown): Readonly<Record<string, string>> {
  if (value === undefined) {
    return {}
  }

  if (!isStringRecord(value)) {
    throw new Error("Expected a string dependency record.")
  }

  return value
}

function isUnknownRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function isStringRecord(value: unknown): value is Readonly<Record<string, string>> {
  return isUnknownRecord(value) && Object.values(value).every((entry) => typeof entry === "string")
}
