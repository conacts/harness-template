import { createVitestConfig } from "@repo/vitest-config/base"
import { allTestIncludes } from "@repo/vitest-config/patterns"

export const allVitestConfig = createVitestConfig({
  include: allTestIncludes,
})

export default allVitestConfig
