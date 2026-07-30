import { env } from "@repo/analytics/env"

let initialization: Promise<void> | undefined

export function initializeAnalytics(): void {
  const projectToken = env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN

  if (projectToken === undefined || projectToken.length === 0) {
    return
  }

  initialization ??= import("posthog-js")
    .then(({ posthog }) => {
      posthog.init(projectToken, {
        api_host: env.NEXT_PUBLIC_POSTHOG_PROXY_PATH,
        ui_host: env.NEXT_PUBLIC_POSTHOG_HOST,
        defaults: "2026-01-30",
      })

      return undefined
    })
    .catch(() => {
      initialization = undefined
    })
}
