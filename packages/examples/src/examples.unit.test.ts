import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import {
  createExampleScenarioEffect,
  defaultExampleScenarioName,
  examplePackageStatus,
  exampleScenarioDefinitions,
  exampleScenarioNames,
  getExampleScenarioDefinition,
  isExampleScenarioName,
  type ExampleScenarioName,
} from "./index.js"
import { ExampleScenarioNotFoundError } from "./errors.js"

describe("@repo/examples shell", () => {
  it.effect("declares incubating package status and scenario vocabulary", () =>
    Effect.sync(() => {
      assert.strictEqual(examplePackageStatus, "incubating")
      assert.deepStrictEqual(exampleScenarioNames, ["artifact-workflow"])
      assert.deepStrictEqual(
        exampleScenarioDefinitions.map((scenarioDefinition) => scenarioDefinition.name),
        [...exampleScenarioNames]
      )
      assert.strictEqual(defaultExampleScenarioName, "artifact-workflow")
      assert.isTrue(exampleScenarioNames.includes(defaultExampleScenarioName))
      assert.isTrue(isExampleScenarioName("artifact-workflow"))
      assert.isFalse(isExampleScenarioName("unknown"))
    })
  )

  it.effect("resolves only implemented scenario definitions", () =>
    Effect.sync(() => {
      assert.deepStrictEqual(getExampleScenarioDefinition("artifact-workflow"), {
        description:
          "Organization, workspace, parsed document, supported evidence claim, export artifact, and optional chat/agent trail.",
        name: "artifact-workflow" satisfies ExampleScenarioName,
        title: "Artifact Workflow",
      })
      assert.strictEqual(getExampleScenarioDefinition("billing-pilot"), null)
    })
  )

  it.effect("creates the selected default scenario", () =>
    Effect.gen(function* () {
      const scenario = yield* createExampleScenarioEffect()

      assert.strictEqual(scenario.manifest.name, defaultExampleScenarioName)
      assert.strictEqual(scenario.manifest.organizationId, scenario.organization.id)
    })
  )

  it.effect("fails typed when a consumer selects an unknown scenario", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        createExampleScenarioEffect({
          name: "billing-pilot",
        })
      )

      assert.instanceOf(error, ExampleScenarioNotFoundError)
      assert.strictEqual(error.scenarioName, "billing-pilot")
    })
  )
})
