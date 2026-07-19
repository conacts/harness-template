import unitConfig from "@repo/vitest-config/unit"
import { defineConfig, mergeConfig } from "vitest/config"

export default mergeConfig(
  unitConfig,
  defineConfig({
    oxc: {
      jsx: {
        runtime: "automatic",
      },
    },
  })
)
