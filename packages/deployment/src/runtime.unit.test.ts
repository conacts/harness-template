import { describe, expect, it } from "vitest"

import {
  deploymentRuntimeKinds,
  getDeploymentRuntime,
  getDeploymentRuntimeSetupHint,
} from "./runtime.js"

describe("getDeploymentRuntime", () => {
  it("keeps the supported runtime values in one shared contract", () => {
    expect(deploymentRuntimeKinds).toEqual(["local", "self-hosted", "vercel"])
  })

  it("preserves local and inferred Vercel behavior", () => {
    expect(getDeploymentRuntime({})).toEqual({ kind: "local" })
    expect(getDeploymentRuntime({ VERCEL: "1" })).toEqual({ kind: "vercel" })
    expect(getDeploymentRuntime({ VERCEL_ENV: "preview" })).toEqual({ kind: "vercel" })
    expect(getDeploymentRuntime({ VERCEL_RELATED_PROJECTS: "[]" })).toEqual({
      kind: "vercel",
    })
    expect(getDeploymentRuntime({ VERCEL_URL: "example.vercel.app" })).toEqual({
      kind: "vercel",
    })
    expect(getDeploymentRuntime({ VERCEL: "", VERCEL_ENV: "preview" })).toEqual({
      kind: "vercel",
    })
    expect(
      getDeploymentRuntime({
        VERCEL: "",
        VERCEL_ENV: "",
        VERCEL_RELATED_PROJECTS: "",
        VERCEL_URL: "",
      })
    ).toEqual({ kind: "local" })
  })

  it("lets an explicit runtime override platform inference", () => {
    expect(getDeploymentRuntime({ DEPLOYMENT_RUNTIME: "local", VERCEL: "1" })).toEqual({
      kind: "local",
    })
    expect(getDeploymentRuntime({ DEPLOYMENT_RUNTIME: "self-hosted", VERCEL: "1" })).toEqual({
      kind: "self-hosted",
    })
    expect(getDeploymentRuntime({ DEPLOYMENT_RUNTIME: "vercel" })).toEqual({ kind: "vercel" })
  })

  it("rejects unsupported runtime values", () => {
    expect(() => getDeploymentRuntime({ DEPLOYMENT_RUNTIME: "remote" })).toThrow(
      'Invalid DEPLOYMENT_RUNTIME "remote". Expected local, self-hosted, or vercel.'
    )
  })
})

describe("getDeploymentRuntimeSetupHint", () => {
  it.each([
    ["local", "Run `pnpm runtime:setup` before harness-template-api build or dev commands."],
    ["self-hosted", "Check the harness-template-api self-hosted environment."],
    [
      "vercel",
      "Check the harness-template-api Vercel project env vars and related project settings for this deployment target.",
    ],
  ] as const)("describes setup for the %s runtime", (kind, expected) => {
    expect(getDeploymentRuntimeSetupHint({ kind }, "harness-template-api")).toBe(expected)
  })
})
