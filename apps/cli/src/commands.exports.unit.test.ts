import {
  parseJsonRequestBody,
  parseOptionalJsonRequestBody,
  readFetchInputUrl,
} from "@repo/vitest-config/fetch"
import { describe, expect, it } from "vitest"

import {
  runExportComplete,
  runExportCreate,
  runExportFail,
  runExportGet,
  runExportList,
} from "./commands.js"

const env = {
  HARNESS_API_DIRECT_URL: "http://127.0.0.1:4000",
  HARNESS_API_URL: "https://api.example.test",
  HARNESS_WORKSPACE: "test-workspace",
}

const exportResponse = {
  byteSize: 26,
  checksumSha256: "sha256:export",
  completedAt: "2026-05-23T00:00:00.000Z",
  createdAt: "2026-05-23T00:00:00.000Z",
  createdByUserId: "user_123",
  errorCode: null,
  errorMessage: null,
  failedAt: null,
  fileName: "evidence-packet.md",
  format: "markdown",
  id: "export_123",
  metadataJson: {
    purpose: "smoke-test",
  },
  mimeType: "text/markdown",
  organizationId: "org_123",
  sourceResource: {
    id: "eclaim_123",
    type: "evidence_claim",
  },
  status: "completed",
  storageObjectId: "obj_123",
  title: "Evidence Packet",
  updatedAt: "2026-05-23T00:00:00.000Z",
  workspaceId: "workspace_123",
}

describe("export CLI command handlers", () => {
  it("creates, lists, and reads export artifacts through the running API", async () => {
    const requests: Array<{
      body?: unknown
      method?: string
      target: string
    }> = []
    const fetch = async (input: string | URL | Request, init?: RequestInit) => {
      const headers = new Headers(init?.headers)

      expect(headers.get("x-api-key")).toBe("test-key")
      requests.push({
        body: parseOptionalJsonRequestBody(init?.body),
        method: init?.method,
        target: readFetchInputUrl(input),
      })

      if (init?.method === "POST") {
        return Response.json(exportResponse, {
          status: 201,
        })
      }

      if (readFetchInputUrl(input).includes("/exports?")) {
        return Response.json({
          exports: [exportResponse],
          total: 1,
        })
      }

      return Response.json(exportResponse)
    }

    await expect(
      runExportCreate({
        apiKey: "test-key",
        createdByUserId: "user_123",
        env,
        fetch,
        fileName: "evidence-packet.md",
        format: "markdown",
        markdownBody: "## Summary\n\nThe control is supported.",
        markdownTitle: "Evidence Packet",
        metadataJson: {
          purpose: "smoke-test",
        },
        organizationId: "org_123",
        sourceResourceId: "eclaim_123",
        sourceResourceType: "evidence_claim",
        title: "Evidence Packet",
        workspaceId: "workspace_123",
      })
    ).resolves.toMatchObject({
      command: "exports create",
      ok: true,
      status: 201,
    })
    await expect(
      runExportList({
        apiKey: "test-key",
        env,
        fetch,
        limit: 100,
        organizationId: "org_123",
        workspaceId: "workspace_123",
      })
    ).resolves.toMatchObject({
      command: "exports list",
      data: {
        total: 1,
      },
      ok: true,
    })
    await expect(
      runExportGet({
        apiKey: "test-key",
        env,
        exportId: "export_123",
        fetch,
        organizationId: "org_123",
      })
    ).resolves.toMatchObject({
      command: "exports get",
      data: {
        id: "export_123",
      },
      ok: true,
    })

    expect(requests).toEqual([
      {
        body: {
          createdByUserId: "user_123",
          fileName: "evidence-packet.md",
          format: "markdown",
          input: {
            body: "## Summary\n\nThe control is supported.",
            title: "Evidence Packet",
          },
          metadataJson: {
            purpose: "smoke-test",
          },
          organizationId: "org_123",
          sourceResource: {
            id: "eclaim_123",
            type: "evidence_claim",
          },
          title: "Evidence Packet",
          workspaceId: "workspace_123",
        },
        method: "POST",
        target: "https://api.example.test/exports",
      },
      {
        body: undefined,
        method: "GET",
        target:
          "https://api.example.test/exports?organizationId=org_123&limit=100&workspaceId=workspace_123",
      },
      {
        body: undefined,
        method: "GET",
        target: "https://api.example.test/exports/export_123?organizationId=org_123",
      },
    ])
  })

  it("creates JSON exports through generated request types", async () => {
    await expect(
      runExportCreate({
        apiKey: "test-key",
        env,
        fetch: async (input, init) => {
          expect(readFetchInputUrl(input)).toBe("https://api.example.test/exports")
          expect(parseJsonRequestBody(init?.body)).toEqual({
            format: "json",
            input: {
              claims: [
                {
                  id: "eclaim_123",
                  supportStatus: "supported",
                },
              ],
            },
            organizationId: "org_123",
            sourceResource: {
              id: "eclaim_123",
              type: "evidence_claim",
            },
            title: "Evidence Packet",
          })

          return Response.json(
            {
              ...exportResponse,
              format: "json",
              mimeType: "application/json",
            },
            {
              status: 201,
            }
          )
        },
        format: "json",
        inputJson: {
          claims: [
            {
              id: "eclaim_123",
              supportStatus: "supported",
            },
          ],
        },
        organizationId: "org_123",
        sourceResource: {
          id: "eclaim_123",
          type: "evidence_claim",
        },
        title: "Evidence Packet",
      })
    ).resolves.toMatchObject({
      command: "exports create",
      ok: true,
      status: 201,
    })
  })

  it("completes and fails export artifacts through lifecycle routes", async () => {
    const requests: Array<{
      body?: unknown
      method?: string
      target: string
    }> = []
    const fetch = async (input: string | URL | Request, init?: RequestInit) => {
      requests.push({
        body: parseOptionalJsonRequestBody(init?.body),
        method: init?.method,
        target: readFetchInputUrl(input),
      })

      return Response.json(exportResponse)
    }

    await expect(
      runExportComplete({
        apiKey: "test-key",
        byteSize: 26,
        checksumSha256: "sha256:export",
        completedAt: "2026-05-23T00:00:00.000Z",
        env,
        exportId: "export_123",
        fetch,
        organizationId: "org_123",
        storageObjectId: "obj_123",
      })
    ).resolves.toMatchObject({
      command: "exports complete",
      ok: true,
      status: 200,
    })
    await expect(
      runExportFail({
        apiKey: "test-key",
        env,
        errorCode: "EXPORT_RENDER_FAILED",
        errorMessage: "Export rendering failed.",
        exportId: "export_123",
        failedAt: "2026-05-23T00:00:00.000Z",
        fetch,
        organizationId: "org_123",
      })
    ).resolves.toMatchObject({
      command: "exports fail",
      ok: true,
      status: 200,
    })

    expect(requests).toEqual([
      {
        body: {
          byteSize: 26,
          checksumSha256: "sha256:export",
          completedAt: "2026-05-23T00:00:00.000Z",
          organizationId: "org_123",
          storageObjectId: "obj_123",
        },
        method: "POST",
        target: "https://api.example.test/exports/export_123/complete",
      },
      {
        body: {
          errorCode: "EXPORT_RENDER_FAILED",
          errorMessage: "Export rendering failed.",
          failedAt: "2026-05-23T00:00:00.000Z",
          organizationId: "org_123",
        },
        method: "POST",
        target: "https://api.example.test/exports/export_123/fail",
      },
    ])
  })

  it("preserves lifecycle API error response bodies", async () => {
    await expect(
      runExportComplete({
        apiKey: "test-key",
        byteSize: 26,
        checksumSha256: "sha256:export",
        env,
        exportId: "export_123",
        fetch: async () =>
          Response.json(
            {
              code: "EXPORT_CONFLICT",
              error: "The export is already completed.",
            },
            {
              status: 409,
            }
          ),
        organizationId: "org_123",
        storageObjectId: "obj_123",
      })
    ).resolves.toMatchObject({
      command: "exports complete",
      error: {
        body: {
          code: "EXPORT_CONFLICT",
          error: "The export is already completed.",
        },
        code: "EXPORT_CONFLICT",
        message: "The export is already completed.",
      },
      ok: false,
      status: 409,
      target: "https://api.example.test/exports/export_123/complete",
    })
  })

  it("validates source resource and format-specific input before making a request", async () => {
    const fetch = async () => {
      throw new Error("fetch should not be called")
    }

    await expect(
      runExportCreate({
        env,
        fetch,
        format: "markdown",
        markdownBody: "## Summary",
        organizationId: "org_123",
        sourceResourceId: "eclaim_123",
        title: "Evidence Packet",
      })
    ).resolves.toMatchObject({
      error: {
        message: "Pass both --source-resource-type and --source-resource-id, or omit both.",
      },
      ok: false,
    })

    await expect(
      runExportCreate({
        env,
        fetch,
        format: "markdown",
        organizationId: "org_123",
        sourceResourceId: "eclaim_123",
        sourceResourceType: "evidence_claim",
        title: "Evidence Packet",
      })
    ).resolves.toMatchObject({
      error: {
        message: "Pass --body when --format markdown is used.",
      },
      ok: false,
    })

    await expect(
      runExportCreate({
        env,
        fetch,
        format: "json",
        markdownBody: "## Summary",
        organizationId: "org_123",
        sourceResourceId: "eclaim_123",
        sourceResourceType: "evidence_claim",
        title: "Evidence Packet",
      })
    ).resolves.toMatchObject({
      error: {
        message: "Pass --input-json when --format json is used.",
      },
      ok: false,
    })
  })
})
