import { createVitestConfig } from "@repo/vitest-config/base"
import { standardTestIncludes } from "@repo/vitest-config/patterns"

export const standardVitestConfig = createVitestConfig({
  include: standardTestIncludes,
})

export default standardVitestConfig
