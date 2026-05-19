import { posthog } from "posthog-js"

import { env } from "./env.js"

export function initializeAnalytics() {
  if (!env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN) {
    return
  }

  posthog.init(env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN, {
    api_host: env.NEXT_PUBLIC_POSTHOG_PROXY_PATH,
    ui_host: env.NEXT_PUBLIC_POSTHOG_UI_HOST ?? getPostHogUiHost(env.NEXT_PUBLIC_POSTHOG_HOST),
    defaults: "2026-01-30",
  })
}

function getPostHogUiHost(host: string) {
  return host.includes("eu.") ? "https://eu.posthog.com" : "https://us.posthog.com"
}
