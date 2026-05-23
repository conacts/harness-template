import type { NextConfig } from "next"
import { createPostHogProxyRewrites } from "@repo/analytics/next-config"
import { withToolbar } from "@repo/feature-flags/lib/toolbar"
import { createNextConfig } from "@repo/next-config"

import { env } from "./env"

const allowedDevOrigins = env.HARNESS_APP_HOST ? [env.HARNESS_APP_HOST] : undefined

const nextConfig = {
  ...createNextConfig({
    rewrites: async () =>
      createPostHogProxyRewrites({
        path: env.NEXT_PUBLIC_POSTHOG_PROXY_PATH,
        postHogHost: env.NEXT_PUBLIC_POSTHOG_HOST,
      }),
  }),
  ...(allowedDevOrigins ? { allowedDevOrigins } : {}),
} satisfies NextConfig

export default withToolbar(nextConfig)
