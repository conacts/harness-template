import type { NextConfig } from "next"
import { fileURLToPath } from "node:url"
import { createPostHogProxyRewrites } from "@repo/analytics/next-config"
import { withToolbar } from "@repo/feature-flags/lib/toolbar"
import { createNextConfig } from "@repo/next-config"

import { env } from "./env"

const allowedDevOrigins =
  env.HARNESS_WEB_HOST !== undefined && env.HARNESS_WEB_HOST.length > 0
    ? [env.HARNESS_WEB_HOST]
    : undefined

const nextConfig = {
  ...createNextConfig({
    rewrites: async () =>
      createPostHogProxyRewrites({
        path: env.NEXT_PUBLIC_POSTHOG_PROXY_PATH,
        postHogHost: env.NEXT_PUBLIC_POSTHOG_HOST,
      }),
    ...(env.DEPLOYMENT_RUNTIME === "self-hosted"
      ? {
          standalone: {
            outputFileTracingRoot: fileURLToPath(new URL("../..", import.meta.url)),
          },
        }
      : {}),
  }),
  ...(allowedDevOrigins ? { allowedDevOrigins } : {}),
} satisfies NextConfig

export default withToolbar(nextConfig)
