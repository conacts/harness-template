export const examplePackageStatus = "incubating"

export const exampleScenarioNames = [
  "artifact-workflow",
  "ai-assistant-workspace",
  "billing-pilot",
] as const

export type ExampleScenarioName = (typeof exampleScenarioNames)[number]

export const defaultExampleScenarioName = "artifact-workflow" satisfies ExampleScenarioName

export function isExampleScenarioName(value: string): value is ExampleScenarioName {
  return exampleScenarioNames.some((scenarioName) => scenarioName === value)
}
