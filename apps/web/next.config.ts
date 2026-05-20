import { createPostHogProxyRewrites } from "@repo/analytics/next-config"
import { createNextConfig } from "@repo/next-config"

import { env } from "./env"

const nextConfig = createNextConfig({
  rewrites: async () =>
    createPostHogProxyRewrites({
      path: env.NEXT_PUBLIC_POSTHOG_PROXY_PATH,
    }),
})

export default nextConfig
