import { describe, expect, it } from "vitest"

import { resolveApiDeploymentCapabilities } from "./deployment-runtime.js"

describe("resolveApiDeploymentCapabilities", () => {
  it.each([
    [
      "local",
      {
        isDeploymentRuntime: false,
        useVercelWorkspaceQueue: false,
      },
    ],
    [
      "self-hosted",
      {
        isDeploymentRuntime: true,
        useVercelWorkspaceQueue: false,
      },
    ],
    [
      "vercel",
      {
        isDeploymentRuntime: true,
        useVercelWorkspaceQueue: true,
      },
    ],
  ] as const)("gates providers for the %s runtime", (kind, expected) => {
    expect(resolveApiDeploymentCapabilities({ kind })).toEqual(expected)
  })
})
