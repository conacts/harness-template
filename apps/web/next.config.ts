import "./env"

import { createPostHogProxyRewrites } from "@repo/analytics/next-config"
import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  transpilePackages: ["@repo/analytics", "@repo/seo", "@repo/ui"],
  async rewrites() {
    return createPostHogProxyRewrites({
      path: process.env.NEXT_PUBLIC_POSTHOG_PROXY_PATH,
    })
  },
  skipTrailingSlashRedirect: true,
}

export default nextConfig
