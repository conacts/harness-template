import crypto from "node:crypto"

import { apiKeyConfigIds } from "@repo/auth"
import {
  cleanupTestDatabaseResources,
  memberBuilder,
  organizationBuilder,
  userBuilder,
} from "@repo/db/testing"
import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"
import { afterEach, beforeAll, describe, expect, it } from "vitest"

import { createCliIntegrationTestEnv, type CliIntegrationTestEnv } from "./env.js"
import { createProgram } from "./index.js"
import type { CliResult, CliSuccess } from "./output.js"

type AuthServerModule = typeof import("@repo/auth/server")
type DbClientModule = typeof import("@repo/db/client")

type CliIntScenario = {
  apiKey: string
  organizationId: string
}

type TestWritableStream = {
  chunks: string[]
  write: (chunk: string) => void
}

let authServer: AuthServerModule
let cliEnv: CliIntegrationTestEnv
let dbClient: DbClientModule

const createdApiKeyIds: string[] = []
const createdOrganizationIds: string[] = []
const createdUserIds: string[] = []

beforeAll(async () => {
  loadResolvedHarnessEnv()
  cliEnv = createCliIntegrationTestEnv()
  ;[authServer, dbClient] = await Promise.all([
    import("@repo/auth/server"),
    import("@repo/db/client"),
  ])

  await assertDatabaseReady()
  await assertRunningApi()
})

afterEach(async () => {
  await cleanupTestDatabaseResources(dbClient.pool, {
    apiKeyIds: createdApiKeyIds,
    organizationIds: createdOrganizationIds,
    userIds: createdUserIds,
  })

  createdApiKeyIds.length = 0
  createdOrganizationIds.length = 0
  createdUserIds.length = 0
})

describe("CLI integration smoke tests", () => {
  it("runs system checks and a workspace lifecycle against the running API", async () => {
    const scenario = await createCliIntScenario()
    const suffix = crypto.randomUUID().slice(0, 8)
    const slug = `cli-int-${Date.now().toString(36)}-${suffix}`
    let workspaceId: string | undefined

    try {
      const health = await runCliCommand<{ ok: true; service: "api" }>(["health"])

      expect(health).toMatchObject({
        command: "health",
        data: {
          ok: true,
          service: "api",
        },
        ok: true,
        status: 200,
      })

      const ready = await runCliCommand<{ database: { ok: boolean }; ok: boolean }>(["ready"])

      expect(ready).toMatchObject({
        command: "ready",
        data: {
          database: {
            ok: true,
          },
          ok: true,
        },
        ok: true,
        status: 200,
      })

      const context = await runCliCommand<{
        actorType: string
        organizationId: string
        permissions: Record<string, string[]>
      }>(["api-keys", "context", "--key", scenario.apiKey])

      expect(context).toMatchObject({
        command: "api-keys context",
        data: {
          actorType: "api_key",
          organizationId: scenario.organizationId,
        },
        ok: true,
        status: 200,
      })
      expect(context.data.permissions.organization).toEqual(
        expect.arrayContaining(["read", "write"])
      )
      expect(context.data.permissions.workspace).toEqual(
        expect.arrayContaining(["create", "delete", "read"])
      )

      const created = await runCliCommand<{
        id: string
        name: string
        organizationId: string
        slug: string
      }>([
        "workspaces",
        "create",
        "--api-key",
        scenario.apiKey,
        "--organization-id",
        scenario.organizationId,
        "--name",
        "CLI Integration Workspace",
        "--slug",
        slug,
      ])

      expect(created).toMatchObject({
        command: "workspaces create",
        data: {
          name: "CLI Integration Workspace",
          organizationId: scenario.organizationId,
          slug,
        },
        ok: true,
        status: 201,
      })
      workspaceId = created.data.id

      const listed = await runCliCommand<{
        workspaces: Array<{ id: string; slug: string }>
      }>([
        "workspaces",
        "list",
        "--api-key",
        scenario.apiKey,
        "--organization-id",
        scenario.organizationId,
      ])

      expect(listed).toMatchObject({
        command: "workspaces list",
        ok: true,
        status: 200,
      })
      expect(listed.data.workspaces).toContainEqual(
        expect.objectContaining({ id: workspaceId, slug })
      )

      const deleted = await runCliCommand<{ deleted: boolean; workspaceId: string }>([
        "workspaces",
        "delete",
        "--api-key",
        scenario.apiKey,
        "--workspace-id",
        workspaceId,
      ])

      expect(deleted).toMatchObject({
        command: "workspaces delete",
        data: {
          deleted: true,
          workspaceId,
        },
        ok: true,
        status: 200,
      })
      workspaceId = undefined
    } finally {
      if (workspaceId) {
        await runCliCommand([
          "workspaces",
          "delete",
          "--api-key",
          scenario.apiKey,
          "--workspace-id",
          workspaceId,
        ]).catch(() => undefined)
      }
    }
  })
})

async function createCliIntScenario(): Promise<CliIntScenario> {
  const suffix = crypto.randomUUID().replaceAll("-", "")
  const testUser = await userBuilder()
    .id(`user_cli_int_${suffix}`)
    .email(`cli-int-${suffix}@example.test`)
    .name("CLI Integration User")
    .emailVerified()
    .insert(dbClient.db)
  const testOrganization = await organizationBuilder()
    .id(`org_cli_int_${suffix}`)
    .name("CLI Integration Organization")
    .slug(`cli-int-${suffix}`)
    .insert(dbClient.db)

  await memberBuilder()
    .id(`member_cli_int_${suffix}`)
    .forUser(testUser)
    .forOrganization(testOrganization)
    .admin()
    .insert(dbClient.db)

  const apiKey = await authServer.createManagedApiKey({
    configId: apiKeyConfigIds.orgTest,
    name: "CLI integration key",
    organizationId: testOrganization.id,
    permissions: {
      organization: ["read", "write"],
      workspace: ["create", "delete", "read"],
    },
    userId: testUser.id,
  })

  createdApiKeyIds.push(apiKey.id)
  createdOrganizationIds.push(testOrganization.id)
  createdUserIds.push(testUser.id)

  return {
    apiKey: apiKey.key,
    organizationId: testOrganization.id,
  }
}

async function runCliCommand<T = unknown>(args: string[]): Promise<CliSuccess<T>> {
  const stdout = createWritableStream()
  const stderr = createWritableStream()
  const previousExitCode = process.exitCode

  process.exitCode = undefined

  try {
    const program = createProgram({
      commandOptions: {
        env: cliEnv,
      },
      stderr,
      stdout,
    })

    await program.parseAsync(["node", "harness-cli", "--direct", ...args], {
      from: "node",
    })

    const output = stdout.chunks.join("")
    const errorOutput = stderr.chunks.join("")
    const result = parseCliResult<T>(output)
    const exitCode = readProcessExitCode()

    if (errorOutput || exitCode || !result.ok) {
      throw new Error(
        [
          `CLI command failed: harness-cli --direct ${args.join(" ")}`,
          `exitCode: ${exitCode ?? 0}`,
          errorOutput ? `stderr:\n${errorOutput}` : undefined,
          `stdout:\n${output}`,
        ]
          .filter(Boolean)
          .join("\n")
      )
    }

    expect(result.target).toMatch(new RegExp(`^${escapeRegExp(cliEnv.HARNESS_API_DIRECT_URL)}`))

    return result
  } finally {
    process.exitCode = previousExitCode
  }
}

function parseCliResult<T>(output: string): CliResult<T> {
  const trimmed = output.trim()

  if (!trimmed) {
    throw new Error("Expected CLI command to write a JSON result.")
  }

  return JSON.parse(trimmed) as CliResult<T>
}

function createWritableStream(): TestWritableStream {
  const chunks: string[] = []

  return {
    chunks,
    write(chunk: string) {
      chunks.push(chunk)
    },
  }
}

function readProcessExitCode(): number | undefined {
  const exitCode: unknown = Reflect.get(process, "exitCode")

  return typeof exitCode === "number" ? exitCode : undefined
}

async function assertRunningApi(): Promise<void> {
  const apiUrl = cliEnv.HARNESS_API_DIRECT_URL
  const response = await fetch(new URL("/health", apiUrl))

  if (!response.ok) {
    throw new Error(
      `Expected a running harness API at ${apiUrl}. Run \`pnpm dev\` before \`pnpm --filter cli test:int\`.`
    )
  }

  const body = (await response.json()) as { ok?: unknown; service?: unknown }

  if (body.ok !== true || body.service !== "api") {
    throw new Error(`Expected ${apiUrl}/health to return the API health payload.`)
  }
}

async function assertDatabaseReady(): Promise<void> {
  try {
    await dbClient.pool.query("select 1")
  } catch (error) {
    throw new Error(
      [
        "CLI integration database is not ready.",
        "Run `pnpm db:setup` before `pnpm --filter cli test:int`.",
        error instanceof Error ? error.message : String(error),
      ].join("\n"),
      { cause: error }
    )
  }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}
