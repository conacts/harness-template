import { z } from "zod"

import { providerDelete, providerRequest } from "./http.js"
import type { PreviewDatabaseProvider } from "./types.js"

const branchSchema = z.object({ created_at: z.string(), id: z.string(), name: z.string() })
const listSchema = z.object({
  branches: z.array(branchSchema),
  pagination: z.object({ next: z.string().optional() }).optional(),
})
const createSchema = z.object({ branch: branchSchema })
const uriSchema = z.object({ uri: z.string().min(1) })

export const createNeonPreviewDatabaseProvider = ({
  apiKey,
  databaseName,
  parentBranchId,
  projectId,
  roleName,
}: {
  apiKey: string
  databaseName: string
  parentBranchId: string
  projectId: string
  roleName: string
}): PreviewDatabaseProvider => {
  const request = <T>(input: {
    init?: RequestInit
    operation: string
    parse: (value: unknown) => T
    path: string
  }) =>
    providerRequest({
      init: {
        ...input.init,
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      },
      operation: input.operation,
      parse: input.parse,
      url: new URL(input.path, "https://console.neon.tech/api/v2/"),
    })

  return {
    async listBranches() {
      const branches = []
      let cursor: string | undefined

      for (let page = 0; page < 10; page += 1) {
        const query = new URLSearchParams({ limit: "100" })
        if (cursor !== undefined) {
          query.set("cursor", cursor)
        }
        const value = await request({
          operation: "List Neon preview branches",
          parse: (body) => listSchema.parse(body),
          path: `projects/${projectId}/branches?${query}`,
        })
        branches.push(
          ...value.branches.map((branch) => ({
            createdAt: branch.created_at,
            id: branch.id,
            name: branch.name,
          }))
        )
        cursor = value.pagination?.next
        if (cursor === undefined) {
          return branches
        }
      }

      throw new Error("Neon preview branch inventory exceeded the bounded 1,000 branch limit.")
    },
    async createBranch(name) {
      const value = await request({
        init: {
          body: JSON.stringify({
            branch: { name, parent_id: parentBranchId },
            endpoints: [{ type: "read_write" }],
          }),
          method: "POST",
        },
        operation: "Create Neon preview branch",
        parse: (body) => createSchema.parse(body),
        path: `projects/${projectId}/branches`,
      })
      return { createdAt: value.branch.created_at, id: value.branch.id, name: value.branch.name }
    },
    async getConnectionUri(branchId) {
      const query = new URLSearchParams({
        branch_id: branchId,
        database_name: databaseName,
        pooled: "true",
        role_name: roleName,
      })
      return (
        await request({
          operation: "Resolve Neon preview connection URI",
          parse: (body) => uriSchema.parse(body),
          path: `projects/${projectId}/connection_uri?${query}`,
        })
      ).uri
    },
    async deleteBranch(branchId) {
      await providerDelete({
        init: { headers: { Authorization: `Bearer ${apiKey}` }, method: "DELETE" },
        notFoundIsSuccess: true,
        operation: "Delete Neon preview branch",
        url: new URL(
          `projects/${projectId}/branches/${branchId}`,
          "https://console.neon.tech/api/v2/"
        ),
      })
    },
  }
}
