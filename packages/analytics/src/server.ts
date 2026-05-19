import "server-only"

import { PostHog } from "posthog-node"

import { env } from "./env.js"

export const analytics = env.NEXT_PUBLIC_POSTHOG_TOKEN
  ? new PostHog(env.NEXT_PUBLIC_POSTHOG_TOKEN, {
      host: env.NEXT_PUBLIC_POSTHOG_HOST,
      flushAt: 1,
      flushInterval: 0,
    })
  : undefined
