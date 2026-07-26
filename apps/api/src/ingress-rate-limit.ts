import type { IngressRateLimitOptions, IngressRateLimitStore } from "@repo/api"

export async function createApiIngressRateLimitOptions(input: {
  readonly createSharedStore?: () => Promise<IngressRateLimitStore>
  readonly requireSharedStore: boolean
}): Promise<IngressRateLimitOptions> {
  if (!input.requireSharedStore) {
    const { createMemoryIngressRateLimitStore } = await import("@repo/api")

    return { store: createMemoryIngressRateLimitStore() }
  }

  const createSharedStore =
    input.createSharedStore ??
    (async () => {
      const { createPostgresIngressRateLimitStore } = await import("@repo/api")

      return createPostgresIngressRateLimitStore()
    })

  return { store: await createSharedStore() }
}
