import type { IngressRateLimitOptions, IngressRateLimitStore } from "@repo/api"

export async function createApiIngressRateLimitOptions(input: {
  readonly createSharedStore?: () => Promise<IngressRateLimitStore>
  readonly isDeploymentRuntime: boolean
  readonly nodeEnv: "development" | "production" | "test"
}): Promise<IngressRateLimitOptions | undefined> {
  if (!input.isDeploymentRuntime && input.nodeEnv !== "production") {
    return undefined
  }

  const createSharedStore =
    input.createSharedStore ??
    (async () => {
      const { createPostgresIngressRateLimitStore } = await import("@repo/api")

      return createPostgresIngressRateLimitStore()
    })

  return { store: await createSharedStore() }
}
