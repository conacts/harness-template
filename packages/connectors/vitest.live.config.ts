import { createVitestConfig } from "@repo/vitest-config/base"

export default createVitestConfig({
  include: ["**/*.live.test.{ts,tsx}"],
})
