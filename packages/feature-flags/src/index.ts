import { createFlag } from "@repo/feature-flags/lib/create-flag"

export const showBetaFeature = createFlag("show-beta-feature", {
  description: "Example boolean feature flag for the template.",
})
