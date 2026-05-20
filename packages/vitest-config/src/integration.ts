import { createVitestConfig } from "@repo/vitest-config/base"
import { integrationTestIncludes } from "@repo/vitest-config/patterns"

const integrationVitestConfig = createVitestConfig({
  include: integrationTestIncludes,
})

export default integrationVitestConfig
