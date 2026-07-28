import { postHogFeatureFlagAdapter } from "@repo/feature-flags/adapters/posthog"
import { createFlag } from "@repo/feature-flags/lib/create-flag"

export const showBetaFeature = createFlag("show-beta-feature", {
  adapter: postHogFeatureFlagAdapter,
  description: "Example boolean feature flag for the template.",
})
