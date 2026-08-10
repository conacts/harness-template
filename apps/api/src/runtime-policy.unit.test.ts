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
        strictTransportSecurity: false,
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
        strictTransportSecurity: false,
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
        strictTransportSecurity: true,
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
        publicApiUrl: "http://staging.local:4101",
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
        publicApiUrl: "http://127.0.0.1:4101",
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
      publicApiUrl: "http://staging.local:4101",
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
        publicApiUrl: "https://api.localhost:1355",
        runtime: { kind: "local" },
        workflowRuntimeEnabled: false,
      }).useInMemoryStorage
    ).toBe(false)
  })

  it("preserves HSTS for a configured self-hosted HTTPS origin", () => {
    expect(
      resolveApiRuntimePolicy({
        hasBlobStorage: false,
        hasEnabledCronJobs: false,
        nodeEnv: "production",
        publicApiUrl: "https://api.staging.example.test",
        runtime: { kind: "self-hosted" },
        workflowRuntimeEnabled: false,
      }).strictTransportSecurity
    ).toBe(true)
  })
})
