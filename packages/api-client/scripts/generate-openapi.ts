import { spawn } from "node:child_process"
import { mkdir, readFile, writeFile } from "node:fs/promises"

import { createApiApp } from "@repo/api"
import openapiTS, { astToString } from "openapi-typescript"
import type { OpenAPI3 } from "openapi-typescript"
import ts from "typescript"

const checkOnly = process.argv.includes("--check")
const srcDirectory = new URL("../src/", import.meta.url)
const openApiJsonPath = new URL("../src/openapi.json", import.meta.url)
const openApiTypesPath = new URL("../src/openapi.generated.ts", import.meta.url)
const jsonExportInputSchemaPath = "#/components/schemas/JsonExportInput"
// Keep recursive JSON export payloads useful in generated clients without
// producing a self-referential interface property.
const jsonExportValueTypeSource =
  "export type JsonExportValue = null | boolean | number | string | JsonExportValue[] | { [key: string]: JsonExportValue };"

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
  const ast = await openapiTS(document as OpenAPI3, {
    inject: jsonExportValueTypeSource,
    transform: (_schema, options) => {
      if (options.path === jsonExportInputSchemaPath) {
        return ts.factory.createTypeReferenceNode("JsonExportValue")
      }

      return undefined
    },
  })
  const source = astToString(ast)

  return formatWithOxfmt(source, openApiTypesPath.pathname)
}

async function formatJson(source: string): Promise<string> {
  return formatWithOxfmt(source, openApiJsonPath.pathname)
}

async function formatWithOxfmt(source: string, filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn("oxfmt", ["--stdin-filepath", filePath], {
      stdio: ["pipe", "pipe", "pipe"],
    })
    const stdout: Array<Buffer> = []
    const stderr: Array<Buffer> = []

    child.stdout.on("data", (chunk: Buffer) => {
      stdout.push(chunk)
    })
    child.stderr.on("data", (chunk: Buffer) => {
      stderr.push(chunk)
    })
    child.on("error", reject)
    child.on("close", (code) => {
      if (code === 0) {
        resolve(Buffer.concat(stdout).toString("utf8"))
        return
      }

      reject(
        new Error(
          [
            `oxfmt failed for ${filePath} with exit code ${code ?? "unknown"}.`,
            Buffer.concat(stderr).toString("utf8").trim(),
          ]
            .filter(Boolean)
            .join("\n")
        )
      )
    })

    child.stdin.end(source)
  })
}

async function assertGeneratedFileCurrent(path: URL, expected: string): Promise<void> {
  const current = await readFile(path, "utf8").catch(() => null)

  if (current !== expected) {
    throw new Error(`${path.pathname} is stale. Run pnpm openapi:generate and commit the result.`)
  }
}

void main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
  process.exitCode = 1
})
