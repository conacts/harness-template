import { defineConfig, type ViteUserConfig } from "vitest/config"

export type VitestTestConfig = NonNullable<ViteUserConfig["test"]>
export type VitestTestConfigOverrides = Omit<VitestTestConfig, "allowOnly"> & {
  readonly allowOnly?: false
}

export const baseVitestTestConfig = {
  allowOnly: false,
  clearMocks: true,
  environment: "node",
  maxWorkers: 2,
  restoreMocks: true,
} satisfies VitestTestConfig

export const baseVitestConfig = defineConfig({
  test: baseVitestTestConfig,
})

export function createVitestConfig(test: VitestTestConfigOverrides = {}) {
  return defineConfig({
    test: {
      ...baseVitestTestConfig,
      ...test,
      allowOnly: false,
    },
  })
}
