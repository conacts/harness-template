import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { existsSync } from "node:fs"
import { mkdtemp, realpath, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const packageDirectory = fileURLToPath(new URL("..", import.meta.url))
const repositoryRoot = fileURLToPath(new URL("../../..", import.meta.url))
const productionEntry = join(packageDirectory, "dist", "resolved-examples", "index.js")
const tsxCliPath = fileURLToPath(import.meta.resolve("tsx/cli"))
const typeScriptExecutable = join(packageDirectory, "node_modules", ".bin", "tsc")

execFileSync("pnpm", ["exec", "turbo", "build", "--filter=@repo/examples"], {
  cwd: repositoryRoot,
  stdio: "inherit",
})

if (!existsSync(productionEntry)) {
  throw new Error("Missing Examples build output for the resolved entrypoint.")
}

const consumerDirectory = await realpath(await mkdtemp(join(tmpdir(), "examples-consumer-")))
const importGuardPath = join(consumerDirectory, "resolved-import-guard.mjs")

try {
  execFileSync(
    "pnpm",
    ["--filter", "@repo/examples", "deploy", "--prod", "--legacy", consumerDirectory],
    {
      cwd: repositoryRoot,
      stdio: ["ignore", "pipe", "pipe"],
    }
  )

  await Promise.all([
    writeFile(join(consumerDirectory, "consumer.ts"), createConsumerSource()),
    writeFile(importGuardPath, createImportGuardSource(consumerDirectory)),
    writeFile(
      join(consumerDirectory, "tsconfig.source.json"),
      createTypeScriptConfig([], packageDirectory)
    ),
    writeFile(
      join(consumerDirectory, "tsconfig.production.json"),
      createTypeScriptConfig(["production"], packageDirectory)
    ),
  ])

  /** @type {Record<string, string>} */
  const typeEntrypoints = {}

  for (const mode of ["source", "production"]) {
    const project = `tsconfig.${mode}.json`
    const expectedTypeEntrypoint = getExpectedTypeEntrypoint(consumerDirectory, mode)

    execFileSync(typeScriptExecutable, ["--project", project], {
      cwd: consumerDirectory,
      stdio: ["ignore", "pipe", "pipe"],
    })

    const compiledFiles = execFileSync(
      typeScriptExecutable,
      ["--project", project, "--listFilesOnly"],
      {
        cwd: consumerDirectory,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      }
    ).split("\n")

    if (!compiledFiles.includes(expectedTypeEntrypoint)) {
      const resolvedFiles = compiledFiles.filter((file) => file.includes("resolved-examples"))

      throw new Error(
        [
          `The ${mode} consumer did not resolve ${expectedTypeEntrypoint}.`,
          `Observed resolved-example files: ${JSON.stringify(resolvedFiles)}`,
        ].join("\n")
      )
    }

    typeEntrypoints[mode] = expectedTypeEntrypoint
  }

  const probeSource = createRuntimeProbeSource()
  const sourceProbe = runProbe([
    tsxCliPath,
    "--import",
    pathToFileURL(importGuardPath).href,
    "--eval",
    probeSource,
  ])
  const productionProbe = runProbe([
    "--conditions=production",
    "--import",
    pathToFileURL(importGuardPath).href,
    "--input-type=module",
    "--eval",
    probeSource,
  ])

  assert.deepStrictEqual(sourceProbe, productionProbe)
  assert.deepStrictEqual(sourceProbe, {
    exportNames: [
      "createExampleResourceKey",
      "createResolvedExample",
      "resolvedExampleContractVersion",
    ],
    name: "billing-pilot",
    resourceKeys: ["organization:org_billing_pilot"],
  })

  process.stdout.write(
    `${JSON.stringify({
      importClosure: "resolved-only",
      modes: ["source", "production"],
      ok: true,
      probe: productionProbe,
      typeEntrypoints,
    })}\n`
  )
} finally {
  await rm(consumerDirectory, {
    force: true,
    recursive: true,
  })
}

/** @returns {string} */
function createConsumerSource() {
  return `
    import {
      createResolvedExample,
      type ResolvedExample,
    } from "@repo/examples/resolved"

    const customResolvedExample = createResolvedExample({
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      graph: {
        agentRunIds: [],
        chatIds: [],
        documentIds: [],
        evidenceClaimIds: [],
        exportArtifactIds: [],
        organizationId: "org_billing_pilot",
        resources: [],
        storageObjectIds: [],
        userIds: [],
        workspaceId: "workspace_billing_pilot",
      },
      id: "resolved_example_billing_pilot",
      name: "billing-pilot",
    })
    const exactCustom: ResolvedExample<"billing-pilot"> = customResolvedExample
    const exactCustomName: "billing-pilot" = customResolvedExample.name

    void exactCustom
    void exactCustomName
  `
}

/** @returns {string} */
function createRuntimeProbeSource() {
  return `
    void (async () => {
      const resolved = await import("@repo/examples/resolved")
      const customResolvedExample = resolved.createResolvedExample({
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        graph: {
          agentRunIds: [],
          chatIds: [],
          documentIds: [],
          evidenceClaimIds: [],
          exportArtifactIds: [],
          organizationId: "org_billing_pilot",
          resources: [{
            resourceId: "org_billing_pilot",
            resourceType: "organization",
          }],
          storageObjectIds: [],
          userIds: [],
          workspaceId: "workspace_billing_pilot",
        },
        id: "resolved_example_billing_pilot",
        name: "billing-pilot",
      })

      process.stdout.write(JSON.stringify({
        exportNames: Object.keys(resolved).sort(),
        name: customResolvedExample.name,
        resourceKeys: customResolvedExample.graph.resourceKeys,
      }))
    })()
  `
}

/**
 * @param {string} consumerRoot
 * @returns {string}
 */
function createImportGuardSource(consumerRoot) {
  const consumerRootUrl = pathToFileURL(`${consumerRoot}/`).href

  return `
    import { registerHooks } from "node:module"

    const consumerRootUrl = ${JSON.stringify(consumerRootUrl)}
    const allowedPackageFiles = new Set([
      "src/resolved-examples/index.ts",
      "src/resolved-examples/resolved-example.ts",
      "src/resolved-examples/types.ts",
      "dist/resolved-examples/index.js",
      "dist/resolved-examples/resolved-example.js",
      "dist/resolved-examples/types.js",
    ])

    registerHooks({
      resolve(specifier, context, nextResolve) {
        if (
          (specifier.startsWith("@repo/") && specifier !== "@repo/examples/resolved") ||
          specifier === "effect"
        ) {
          throw new Error(\`Resolved entrypoint reached forbidden package \${specifier}.\`)
        }

        const result = nextResolve(specifier, context)

        if (result.url.startsWith(consumerRootUrl)) {
          const relativeUrl = result.url.slice(consumerRootUrl.length)
          const isPackageSource = relativeUrl.startsWith("src/") || relativeUrl.startsWith("dist/")

          if (isPackageSource && !allowedPackageFiles.has(relativeUrl)) {
            throw new Error(\`Resolved entrypoint reached forbidden package file \${relativeUrl}.\`)
          }
        }

        return result
      },
    })
  `
}

/**
 * @param {readonly string[]} customConditions
 * @param {string} nodeTypeRoot
 * @returns {string}
 */
function createTypeScriptConfig(customConditions, nodeTypeRoot) {
  return `${JSON.stringify(
    {
      compilerOptions: {
        customConditions,
        module: "NodeNext",
        moduleResolution: "NodeNext",
        noEmit: true,
        strict: true,
        target: "ES2024",
        typeRoots: [join(nodeTypeRoot, "node_modules", "@types")],
        types: ["node"],
      },
      files: ["consumer.ts"],
    },
    null,
    2
  )}\n`
}

/**
 * @param {string} consumerRoot
 * @param {string} mode
 * @returns {string}
 */
function getExpectedTypeEntrypoint(consumerRoot, mode) {
  if (mode === "production") {
    return join(consumerRoot, "dist", "resolved-examples", "index.d.ts")
  }

  if (mode === "source") {
    return join(consumerRoot, "src", "resolved-examples", "index.ts")
  }

  throw new Error(`Unsupported Examples consumer mode: ${mode}`)
}

/**
 * @param {string[]} args
 * @returns {Record<string, unknown>}
 */
function runProbe(args) {
  const output = execFileSync(process.execPath, args, {
    cwd: consumerDirectory,
    encoding: "utf8",
    env: {
      NODE_ENV: "test",
    },
    stdio: ["ignore", "pipe", "pipe"],
  })
  /** @type {unknown} */
  const parsed = JSON.parse(output)

  if (!isUnknownRecord(parsed)) {
    throw new Error("Expected the resolved-example import probe to return an object.")
  }

  return parsed
}

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isUnknownRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
