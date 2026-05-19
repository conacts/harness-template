import { createVitestConfig } from "@repo/vitest-config/base"
import { integrationTestIncludes } from "@repo/vitest-config/patterns"

export const integrationVitestConfig = createVitestConfig({
  include: integrationTestIncludes,
})

export default integrationVitestConfig
