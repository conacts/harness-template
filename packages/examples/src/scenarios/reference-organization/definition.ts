import type { ExampleDefinition } from "../../examples.js"

export const referenceOrganizationExampleName = "reference-organization"
export const referenceOrganizationExampleDate = new Date("2026-08-01T00:00:00.000Z")

export const referenceOrganizationExampleDefinition = {
  description:
    "Browser-ready local organization with owner, admin, member, outsider, and one workspace.",
  name: referenceOrganizationExampleName,
  title: "Reference Organization",
} as const satisfies ExampleDefinition
