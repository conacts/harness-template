import { describe, expect, it } from "vitest"

import { resolveApiRuntimePolicy } from "./runtime-policy.js"

describe("resolveApiRuntimePolicy", () => {
  it.each([
    [
      "local",
      {
        includeHarnessDevTools: true,
        requireSharedIngressRateLimitStore: false,
        startWorkflows: false,
        useInMemoryStorage: true,
        useVercelWorkspaceQueue: false,
      },
    ],
    [
      "self-hosted",
      {
        includeHarnessDevTools: false,
        requireSharedIngressRateLimitStore: true,
        startWorkflows: false,
        useInMemoryStorage: false,
        useVercelWorkspaceQueue: false,
      },
    ],
    [
      "vercel",
      {
        includeHarnessDevTools: false,
        requireSharedIngressRateLimitStore: true,
        startWorkflows: true,
        useInMemoryStorage: false,
        useVercelWorkspaceQueue: true,
      },
    ],
  ] as const)("resolves all API capabilities for the %s runtime", (kind, expected) => {
    expect(
      resolveApiRuntimePolicy({
        hasBlobStorage: false,
        hasEnabledCronJobs: true,
        nodeEnv: "development",
        runtime: { kind },
        workflowRuntimeEnabled: false,
      })
    ).toEqual(expected)
  })

  it("keeps production-only safeguards independent from local storage behavior", () => {
    expect(
      resolveApiRuntimePolicy({
        hasBlobStorage: false,
        hasEnabledCronJobs: false,
        nodeEnv: "production",
        runtime: { kind: "local" },
        workflowRuntimeEnabled: false,
      })
    ).toMatchObject({
      includeHarnessDevTools: false,
      requireSharedIngressRateLimitStore: true,
      useInMemoryStorage: true,
    })
  })

  it("enables workflows explicitly outside Vercel only when cron jobs exist", () => {
    const baseInput = {
      hasBlobStorage: false,
      nodeEnv: "production" as const,
      runtime: { kind: "self-hosted" as const },
      workflowRuntimeEnabled: true,
    }

    expect(
      resolveApiRuntimePolicy({
        ...baseInput,
        hasEnabledCronJobs: true,
      }).startWorkflows
    ).toBe(true)
    expect(
      resolveApiRuntimePolicy({
        ...baseInput,
        hasEnabledCronJobs: false,
      }).startWorkflows
    ).toBe(false)
  })

  it("disables in-memory storage when durable Blob storage is configured", () => {
    expect(
      resolveApiRuntimePolicy({
        hasBlobStorage: true,
        hasEnabledCronJobs: false,
        nodeEnv: "development",
        runtime: { kind: "local" },
        workflowRuntimeEnabled: false,
      }).useInMemoryStorage
    ).toBe(false)
  })
})
