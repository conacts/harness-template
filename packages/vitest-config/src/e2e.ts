import { createVitestConfig } from "@repo/vitest-config/base"
import { e2eTestIncludes } from "@repo/vitest-config/patterns"

export const e2eVitestConfig = createVitestConfig({
  fileParallelism: false,
  hookTimeout: 30_000,
  include: e2eTestIncludes,
  testTimeout: 30_000,
})

export default e2eVitestConfig
