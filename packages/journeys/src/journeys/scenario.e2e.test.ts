import { Effect } from "effect"
import { describe, expect, test } from "vitest"

import { createOrganizationAdminWorkspaceFlow } from "../flows/index.js"

describe("journey scenario fixture", () => {
  test("cleans up scoped resources after the use block completes", async () => {
    const resourceIds = await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const scenario = yield* createOrganizationAdminWorkspaceFlow()

          return {
            apiKeyId: scenario.apiKeyId,
            organizationId: scenario.organizationId,
            userId: scenario.userId,
            workspaceId: scenario.workspaceId,
          }
        })
      )
    )
    const { pool } = await import("@repo/db/client")
    const result = await pool.query<{
      api_key_exists: boolean
      organization_exists: boolean
      user_exists: boolean
      workspace_exists: boolean
    }>(
      `select
        exists(select 1 from "organization" where "id" = $1) as organization_exists,
        exists(select 1 from "user" where "id" = $2) as user_exists,
        exists(select 1 from "workspace" where "id" = $3) as workspace_exists,
        exists(select 1 from "apikey" where "id" = $4) as api_key_exists`,
      [
        resourceIds.organizationId,
        resourceIds.userId,
        resourceIds.workspaceId,
        resourceIds.apiKeyId,
      ]
    )

    expect(result.rows[0]).toEqual({
      api_key_exists: false,
      organization_exists: false,
      user_exists: false,
      workspace_exists: false,
    })
  })
})
