import type { DeploymentRuntime } from "@repo/deployment/runtime"

export type ApiDeploymentCapabilities = {
  isDeploymentRuntime: boolean
  useVercelWorkspaceQueue: boolean
}

export function resolveApiDeploymentCapabilities(
  runtime: DeploymentRuntime
): ApiDeploymentCapabilities {
  return {
    isDeploymentRuntime: runtime.kind !== "local",
    useVercelWorkspaceQueue: runtime.kind === "vercel",
  }
}
