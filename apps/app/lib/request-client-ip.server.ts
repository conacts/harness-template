import type { DeploymentRuntimeKind } from "@repo/deployment/runtime"
import { normalizeTrustedClientIp } from "@repo/auth/trusted-ingress"

type HeaderReader = {
  get(name: string): string | null
}

export function resolveServerRequestClientIp(
  headers: HeaderReader,
  runtime: DeploymentRuntimeKind
): string | undefined {
  if (runtime !== "vercel") {
    return undefined
  }

  return normalizeTrustedClientIp(headers.get("x-vercel-forwarded-for"))
}
