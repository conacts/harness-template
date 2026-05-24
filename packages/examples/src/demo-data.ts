export const demoDataPackageStatus = "incubating"

export const demoScenarioNames = [
  "artifact-workflow",
  "ai-assistant-workspace",
  "billing-pilot",
] as const

export type DemoScenarioName = (typeof demoScenarioNames)[number]

export function isDemoScenarioName(value: string): value is DemoScenarioName {
  return demoScenarioNames.some((scenarioName) => scenarioName === value)
}
