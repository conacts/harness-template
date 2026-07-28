import type { NextConfig } from "next"
import { fileURLToPath } from "node:url"
import { createPostHogProxyRewrites } from "@repo/analytics/next-config"
import { createNextConfig } from "@repo/next-config"

import { env } from "./env"

const allowedDevOrigins =
  env.HARNESS_APP_HOST !== undefined && env.HARNESS_APP_HOST.length > 0
    ? [env.HARNESS_APP_HOST]
    : undefined
const enableLocalTestProxy = env.NODE_ENV === "development" || Boolean(env.HARNESS_WORKSPACE)
const sharedConfig = createNextConfig({
  rewrites: async () => [
    {
      source: "/api/auth/:path*",
      destination: `${env.NEXT_PUBLIC_API_URL}/api/auth/:path*`,
    },
    {
      source: "/api/product/api-keys",
      destination: `${env.NEXT_PUBLIC_API_URL}/api-keys`,
    },
    {
      source: "/api/product/api-keys/:path*",
      destination: `${env.NEXT_PUBLIC_API_URL}/api-keys/:path*`,
    },
    ...createPostHogProxyRewrites({
      path: env.NEXT_PUBLIC_POSTHOG_PROXY_PATH,
      postHogHost: env.NEXT_PUBLIC_POSTHOG_HOST,
    }),
  ],
  ...(env.DEPLOYMENT_RUNTIME === "self-hosted"
    ? {
        standalone: {
          outputFileTracingRoot: fileURLToPath(new URL("../..", import.meta.url)),
        },
      }
    : {}),
})

const nextConfig = {
  ...sharedConfig,
  ...(enableLocalTestProxy
    ? {
        experimental: {
          ...sharedConfig.experimental,
          testProxy: true,
        },
      }
    : {}),
  ...(allowedDevOrigins ? { allowedDevOrigins } : {}),
} satisfies NextConfig

export default nextConfig
