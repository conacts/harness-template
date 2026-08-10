import type { DeploymentRuntime } from "@repo/deployment/runtime"

export type ApiRuntimePolicy = {
  includeHarnessDevTools: boolean
  requireSharedIngressRateLimitStore: boolean
  startWorkflows: boolean
  strictTransportSecurity: boolean
  useInMemoryStorage: boolean
  useVercelWorkspaceQueue: boolean
}

export function resolveApiRuntimePolicy(input: {
  hasBlobStorage: boolean
  hasEnabledCronJobs: boolean
  nodeEnv: "development" | "production" | "test"
  publicApiUrl: string
  runtime: DeploymentRuntime
  workflowRuntimeEnabled: boolean
}): ApiRuntimePolicy {
  const isHostedRuntime = input.runtime.kind !== "local"

  return {
    includeHarnessDevTools: !isHostedRuntime && input.nodeEnv !== "production",
    requireSharedIngressRateLimitStore: isHostedRuntime || input.nodeEnv === "production",
    startWorkflows:
      input.hasEnabledCronJobs && (input.runtime.kind === "vercel" || input.workflowRuntimeEnabled),
    strictTransportSecurity:
      input.runtime.kind !== "self-hosted" || new URL(input.publicApiUrl).protocol === "https:",
    useInMemoryStorage: !isHostedRuntime && !input.hasBlobStorage,
    useVercelWorkspaceQueue: input.runtime.kind === "vercel",
  }
}
