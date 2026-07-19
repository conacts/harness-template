import standardConfig from "@repo/vitest-config/standard"
import { defineConfig, mergeConfig } from "vitest/config"

export default mergeConfig(
  standardConfig,
  defineConfig({
    oxc: {
      jsx: {
        runtime: "automatic",
      },
    },
  })
)
