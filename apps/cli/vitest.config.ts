import { createVitestConfig } from "@repo/vitest-config/base"
import { standardTestIncludes } from "@repo/vitest-config/patterns"
import { configDefaults } from "vitest/config"

const cliVitestConfig = createVitestConfig({
  exclude: [...configDefaults.exclude, "src/cli.int.test.ts"],
  include: standardTestIncludes,
})

export default cliVitestConfig
