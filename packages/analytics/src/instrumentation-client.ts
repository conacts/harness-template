import { posthog } from "posthog-js"

import { env } from "@repo/analytics/env"

export function initializeAnalytics() {
  if (
    env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN === undefined ||
    env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN.length === 0
  ) {
    return
  }

  posthog.init(env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN, {
    api_host: env.NEXT_PUBLIC_POSTHOG_PROXY_PATH,
    ui_host: env.NEXT_PUBLIC_POSTHOG_HOST,
    defaults: "2026-01-30",
  })
}
