import { defineConfig } from "vitest/config"

export const unitTestIncludes = ["**/*.unit.test.{ts,tsx}"]

export const integrationTestIncludes = ["**/*.int.test.{ts,tsx}"]

export const e2eTestIncludes = ["**/*.e2e.test.{ts,tsx}"]

export const standardTestIncludes = [
  ...unitTestIncludes,
  ...integrationTestIncludes,
]

export const allTestIncludes = [...standardTestIncludes, ...e2eTestIncludes]

export const allVitestConfig = defineConfig({
  test: {
    include: allTestIncludes,
  },
})

export const e2eVitestConfig = defineConfig({
  test: {
    environment: "node",
    fileParallelism: false,
    hookTimeout: 30_000,
    include: e2eTestIncludes,
    testTimeout: 30_000,
  },
})

export const integrationVitestConfig = defineConfig({
  test: {
    include: integrationTestIncludes,
  },
})

export const standardVitestConfig = defineConfig({
  test: {
    include: standardTestIncludes,
  },
})

export const unitVitestConfig = defineConfig({
  test: {
    include: unitTestIncludes,
  },
})
