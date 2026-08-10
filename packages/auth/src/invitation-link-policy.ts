import type { DeploymentRuntime } from "@repo/deployment/runtime"

export function shouldAllowHttpInvitationLinks(runtime: DeploymentRuntime): boolean {
  return runtime.kind !== "vercel"
}
