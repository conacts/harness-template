import type { IngressRateLimitOptions, IngressRateLimitStore } from "@repo/api"

export async function createApiIngressRateLimitOptions(input: {
  readonly createSharedStore?: () => Promise<IngressRateLimitStore>
  readonly identitySecret: string
  readonly isDeploymentRuntime: boolean
  readonly nodeEnv: "development" | "production" | "test"
}): Promise<IngressRateLimitOptions> {
  if (!input.isDeploymentRuntime && input.nodeEnv !== "production") {
    const { createMemoryIngressRateLimitStore } = await import("@repo/api")

    return {
      store: createMemoryIngressRateLimitStore(),
      trustedIdentitySecret: input.identitySecret,
    }
  }

  const createSharedStore =
    input.createSharedStore ??
    (async () => {
      const { createPostgresIngressRateLimitStore } = await import("@repo/api")

      return createPostgresIngressRateLimitStore()
    })

  return {
    store: await createSharedStore(),
    trustedIdentitySecret: input.identitySecret,
  }
}
