import { PostHog } from "posthog-node"

import { env } from "@repo/analytics/env"
import { resolvePostHogIngestHost } from "./next-config.js"

export const analytics =
  env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN !== undefined &&
  env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN.length > 0
    ? new PostHog(env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN, {
        host: resolvePostHogIngestHost(env.NEXT_PUBLIC_POSTHOG_HOST),
        flushAt: 1,
        flushInterval: 0,
      })
    : undefined
