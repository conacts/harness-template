import "server-only"

import { analytics } from "@repo/analytics/server"
import { flag } from "flags/next"

export type FeatureFlagActor = {
  readonly key: string
}

export type CreateFeatureFlagOptions = {
  readonly defaultValue?: boolean
  readonly description?: string
  readonly identify?: () => Promise<FeatureFlagActor | null | undefined>
}

export function createFlag(key: string, options: CreateFeatureFlagOptions = {}) {
  const defaultValue = options.defaultValue ?? false

  return flag<boolean>({
    key,
    defaultValue,
    description: options.description,
    options: [
      { value: false, label: "Off" },
      { value: true, label: "On" },
    ],
    async decide() {
      const actor = await options.identify?.()

      if (!actor?.key || !analytics) {
        return defaultValue
      }

      const isEnabled = await analytics.isFeatureEnabled(key, actor.key)

      return isEnabled ?? defaultValue
    },
  })
}
