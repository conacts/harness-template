import { defineConfig, type ViteUserConfig } from "vitest/config"

export type VitestTestConfig = NonNullable<ViteUserConfig["test"]>

export const baseVitestTestConfig = {
  clearMocks: true,
  environment: "node",
  maxWorkers: 2,
  restoreMocks: true,
} satisfies VitestTestConfig

export const baseVitestConfig = defineConfig({
  test: baseVitestTestConfig,
})

export function createVitestConfig(test: VitestTestConfig = {}) {
  return defineConfig({
    test: {
      ...baseVitestTestConfig,
      ...test,
    },
  })
}
