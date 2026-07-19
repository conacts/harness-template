import { describe, expect, expectTypeOf, it } from "vitest"

import type { OperationResponse } from "./index.js"
import type { components } from "./openapi.generated.js"

describe("generated OpenAPI contract", () => {
  it("accepts an application context that requires organization selection", () => {
    const response = {
      actor: null,
      activeOrganization: null,
      organizations: [
        {
          id: "org_123",
          logo: null,
          name: "Harness Operations",
          slug: "harness-operations",
        },
      ],
      user: {
        email: "owner@example.test",
        id: "user_123",
        image: null,
        name: "Harness Owner",
      },
    } satisfies OperationResponse<"getApplicationSessionContext", 200>

    expectTypeOf(response.actor).toEqualTypeOf<null>()
    expectTypeOf<
      components["schemas"]["ApplicationSessionContextResponse"]["actor"]
    >().toEqualTypeOf<components["schemas"]["SessionActorContextResponse"] | null>()
    expect(response.actor).toBeNull()
  })
})
