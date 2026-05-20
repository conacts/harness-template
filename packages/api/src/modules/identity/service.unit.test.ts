import { describe, expect, it } from "vitest"

import { createIdentityService, identityResources } from "./service.js"

describe("identity service", () => {
  it("describes the Better Auth-backed identity boundary", () => {
    const service = createIdentityService({
      authBasePath: "/api/auth",
    })

    expect(service.getOverview()).toEqual({
      authBasePath: "/api/auth",
      module: "identity",
      provider: "better-auth",
      resources: [...identityResources],
    })
  })

  it("does not expose the shared identity resource list for mutation", () => {
    const service = createIdentityService({
      authBasePath: "/api/auth",
    })
    const overview = service.getOverview()

    overview.resources.pop()

    expect(service.getOverview().resources).toEqual([...identityResources])
  })
})
