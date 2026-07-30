import { env } from "@repo/analytics/env"

const automaticRetryDelayMs = 1_000

let initialization: Promise<void> | undefined
let retryTimeout: ReturnType<typeof setTimeout> | undefined

function startInitialization(projectToken: string, retryOnFailure: boolean): void {
  initialization = import("posthog-js")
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

      if (retryOnFailure) {
        retryTimeout = setTimeout(() => {
          retryTimeout = undefined

          if (initialization === undefined) {
            startInitialization(projectToken, false)
          }
        }, automaticRetryDelayMs)
      }
    })
}

export function initializeAnalytics(): void {
  const projectToken = env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN

  if (
    projectToken === undefined ||
    projectToken.length === 0 ||
    initialization !== undefined ||
    retryTimeout !== undefined
  ) {
    return
  }

  startInitialization(projectToken, true)
}
