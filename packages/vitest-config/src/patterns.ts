export const unitTestIncludes = ["**/*.unit.test.{ts,tsx}"]

export const integrationTestIncludes = ["**/*.int.test.{ts,tsx}"]

export const e2eTestIncludes = ["**/*.e2e.test.{ts,tsx}"]

export const standardTestIncludes = [
  ...unitTestIncludes,
  ...integrationTestIncludes,
]

export const allTestIncludes = [...standardTestIncludes, ...e2eTestIncludes]
