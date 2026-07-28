import "server-only"

import { analytics } from "@repo/analytics/server"
import type { Adapter } from "flags"

import type { FeatureFlagActor } from "../lib/create-flag.js"

export type PostHogFlagEvaluation = {
  readonly getFlag: (key: string) => unknown
}

export type PostHogFlagClient = {
  readonly evaluateFlags: (
    actorKey: string,
    options: { readonly flagKeys: string[] }
  ) => Promise<PostHogFlagEvaluation>
}

export function createPostHogFeatureFlagAdapter(
  client: PostHogFlagClient
): Adapter<boolean, FeatureFlagActor> {
  return {
    adapterId: "posthog-feature-flags",
    async decide({ defaultValue, entities, key }) {
      const fallback = typeof defaultValue === "boolean" ? defaultValue : false

      if (entities?.key === undefined || entities.key.length === 0) {
        return fallback
      }

      const flags = await client.evaluateFlags(entities.key, { flagKeys: [key] })
      const evaluatedValue = flags.getFlag(key)

      return typeof evaluatedValue === "boolean" ? evaluatedValue : fallback
    },
  }
}

const configuredAnalytics = analytics

export const postHogFeatureFlagAdapter =
  configuredAnalytics === undefined
    ? undefined
    : createPostHogFeatureFlagAdapter({
        evaluateFlags: (actorKey, options) => configuredAnalytics.evaluateFlags(actorKey, options),
      })

export function requirePostHogFeatureFlagAdapter(): Adapter<boolean, FeatureFlagActor> {
  if (postHogFeatureFlagAdapter === undefined) {
    throw new Error(
      "NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN is required when the PostHog feature flag adapter is selected."
    )
  }

  return postHogFeatureFlagAdapter
}
