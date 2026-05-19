import { mkdir, readFile, writeFile } from "node:fs/promises"

import { createApiApp } from "@repo/api"
import openapiTS, { astToString } from "openapi-typescript"
import type { OpenAPI3 } from "openapi-typescript"
import prettier from "prettier"

const checkOnly = process.argv.includes("--check")
const prettierConfigPath = new URL("../../../.prettierrc", import.meta.url)
const srcDirectory = new URL("../src/", import.meta.url)
const openApiJsonPath = new URL("../src/openapi.json", import.meta.url)
const openApiTypesPath = new URL("../src/openapi.generated.ts", import.meta.url)

async function main(): Promise<void> {
  const document = await createOpenApiDocument()
  const [openApiJson, openApiTypes] = await Promise.all([
    formatJson(`${JSON.stringify(document, null, 2)}\n`),
    createOpenApiTypes(document),
  ])

  if (checkOnly) {
    await assertGeneratedFileCurrent(openApiJsonPath, openApiJson)
    await assertGeneratedFileCurrent(openApiTypesPath, openApiTypes)
    process.stdout.write("OpenAPI client contract is current.\n")
    return
  }

  await mkdir(srcDirectory, {
    recursive: true,
  })
  await Promise.all([
    writeFile(openApiJsonPath, openApiJson),
    writeFile(openApiTypesPath, openApiTypes),
  ])
  process.stdout.write("Generated OpenAPI client contract.\n")
}

async function createOpenApiDocument(): Promise<unknown> {
  const app = createApiApp({
    authRequestHandler: () => Response.json({ ok: true }),
    checkDatabase: async () => ({ ok: true }),
    verifyApiKey: async () => null,
  })
  const response = await app.request("/openapi.json")

  if (!response.ok) {
    throw new Error(`Failed to generate OpenAPI document: ${response.status}`)
  }

  return response.json()
}

async function createOpenApiTypes(document: unknown): Promise<string> {
  const ast = await openapiTS(document as OpenAPI3)
  const source = astToString(ast)
  const config = await resolvePrettierConfig()

  return prettier.format(source, {
    ...config,
    parser: "typescript",
  })
}

async function formatJson(source: string): Promise<string> {
  const config = await resolvePrettierConfig()

  return prettier.format(source, {
    ...config,
    parser: "json",
  })
}

async function resolvePrettierConfig(): Promise<prettier.Options> {
  return (await prettier.resolveConfig(prettierConfigPath.pathname)) ?? {}
}

async function assertGeneratedFileCurrent(
  path: URL,
  expected: string
): Promise<void> {
  const current = await readFile(path, "utf8").catch(() => null)

  if (current !== expected) {
    throw new Error(
      `${path.pathname} is stale. Run pnpm openapi:generate and commit the result.`
    )
  }
}

void main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : error}\n`)
  process.exitCode = 1
})
