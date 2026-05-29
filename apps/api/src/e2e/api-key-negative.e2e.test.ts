import { createE2eApiClient, type E2eApiClient } from "./testing/api-client.js"
import { expectE2eApiError, type ExpectedE2eApiError } from "./testing/assertions.js"
import { createApiE2eScenario } from "./testing/scenario.js"
import { describe, test } from "./testing/test.js"

describe("API key authorization e2e", () => {
  test("rejects invalid API keys", async ({ scenario }) => {
    const invalidApi = createE2eApiClient({
      apiKey: "org_test_invalid",
      baseUrl: scenario.apiUrl,
    })

    await expectE2eApiError(invalidApi.getApiKeyContext(), {
      code: "API_KEY_INVALID",
      error: "Invalid API key.",
      status: 401,
    })
  })

  test("rejects revoked API keys", async ({ api, scenario }) => {
    await scenario.revokeApiKey()

    await expectE2eApiError(api.getApiKeyContext(), {
      code: "API_KEY_INVALID",
      error: "Invalid API key.",
      status: 401,
    })
  })

  test("rejects workspace writes when the API key lacks write permission", async () => {
    const scenario = await createApiE2eScenario({
      permissions: {
        organization: ["read"],
      },
    })
    const readOnlyApi = createE2eApiClient({
      apiKey: scenario.apiKey,
      baseUrl: scenario.apiUrl,
    })

    try {
      await expectWorkspaceCreateRejected(readOnlyApi, scenario.organizationId, {
        code: "API_KEY_FORBIDDEN",
        error: "API key is missing required permissions.",
        status: 403,
      })
    } finally {
      await scenario.cleanup()
    }
  })

  test("rejects workspace writes when the API key lacks product action permission", async () => {
    const scenario = await createApiE2eScenario({
      permissions: {
        organization: ["read", "write"],
      },
    })
    const organizationOnlyApi = createE2eApiClient({
      apiKey: scenario.apiKey,
      baseUrl: scenario.apiUrl,
    })

    try {
      await expectWorkspaceCreateRejected(organizationOnlyApi, scenario.organizationId, {
        code: "WORKSPACE_ACCESS_DENIED",
        error: "API key is missing required permission workspace:create.",
        status: 403,
      })
    } finally {
      await scenario.cleanup()
    }
  })

  test("rejects access to another organization", async ({ api, scenario }) => {
    const otherOrganization = await scenario.createOrganization()

    await expectE2eApiError(
      api.listWorkspaces({
        organizationId: otherOrganization.id,
      }),
      {
        code: "WORKSPACE_ORGANIZATION_FORBIDDEN",
        error:
          "Workspace operations require an organization-scoped actor for the requested organization.",
        status: 403,
      }
    )

    await expectWorkspaceCreateRejected(api, otherOrganization.id, {
      code: "WORKSPACE_ORGANIZATION_FORBIDDEN",
      error:
        "Workspace operations require an organization-scoped actor for the requested organization.",
      status: 403,
    })
  })
})

async function expectWorkspaceCreateRejected(
  api: E2eApiClient,
  organizationId: string,
  expected: ExpectedE2eApiError
): Promise<void> {
  await expectE2eApiError(
    api.createWorkspace({
      name: "Rejected E2E Workspace",
      organizationId,
      slug: `rejected-${Date.now().toString(36)}`,
    }),
    expected
  )
}
