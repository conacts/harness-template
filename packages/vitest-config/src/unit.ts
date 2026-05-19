import { createVitestConfig } from "@repo/vitest-config/base"
import { unitTestIncludes } from "@repo/vitest-config/patterns"

export const unitVitestConfig = createVitestConfig({
  include: unitTestIncludes,
})

export default unitVitestConfig
