import { defineConfig } from "vitest/config"

export const unitTestIncludes = ["**/*.unit.test.{ts,tsx}"]

export const integrationTestIncludes = ["**/*.int.test.{ts,tsx}"]

export const e2eTestIncludes = ["**/*.e2e.test.{ts,tsx}"]

export const allTestIncludes = [
  ...unitTestIncludes,
  ...integrationTestIncludes,
  ...e2eTestIncludes,
]

export const allVitestConfig = defineConfig({
  test: {
    include: allTestIncludes,
  },
})

export const integrationVitestConfig = defineConfig({
  test: {
    include: integrationTestIncludes,
  },
})

export const unitVitestConfig = defineConfig({
  test: {
    include: unitTestIncludes,
  },
})
