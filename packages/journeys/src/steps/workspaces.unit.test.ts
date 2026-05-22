import { afterEach, describe, expect, test, vi } from "vitest"

import { createJourneyApiClient } from "../api-client.js"
import { JourneyDecodeError } from "../errors.js"
import { createWorkspaceStep } from "./workspaces.js"

describe("workspace journey steps", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  test("returns a typed decode error for malformed API responses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ id: "" }), {
            status: 201,
          })
      )
    )
    const client = createJourneyApiClient({
      apiKey: "journey_test_key",
      baseUrl: "https://api.example.test",
    })

    await expect(
      createWorkspaceStep(client, {
        name: "Broken response workspace",
        organizationId: "org_test",
        slug: "broken-response",
      })
    ).rejects.toBeInstanceOf(JourneyDecodeError)
  })
})
