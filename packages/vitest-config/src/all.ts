import { createVitestConfig } from "@repo/vitest-config/base"
import { allTestIncludes } from "@repo/vitest-config/patterns"

const allVitestConfig = createVitestConfig({
  include: allTestIncludes,
})

export default allVitestConfig
