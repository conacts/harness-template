import assert from "node:assert/strict"
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import test from "node:test"

import { collectAgentGuidanceFailures, requiredRootAgentRoutes } from "./check-agent-guidance.mjs"

function createFixture() {
  const root = mkdtempSync(path.join(os.tmpdir(), "agent-guidance-check-"))

  for (const route of requiredRootAgentRoutes) {
    mkdirSync(path.dirname(path.join(root, route)), { recursive: true })
    writeFileSync(path.join(root, route), `fixture for ${route}\n`)
  }

  writeFileSync(
    path.join(root, "AGENTS.md"),
    requiredRootAgentRoutes.map((route) => `- [${route}](${route})`).join("\n")
  )
  writeFileSync(
    path.join(root, "docs/harness/agent-guidance.md"),
    [
      "# Detailed guidance",
      "",
      "[Root map](../../AGENTS.md)",
      "",
      "## Change Routing",
      "",
      "## Operating Rules",
      "",
      "## When Adding Harness Behavior",
      "",
    ].join("\n")
  )

  return root
}

void test("accepts the short root map and detailed guidance contract", () => {
  const root = createFixture()

  try {
    assert.deepEqual(collectAgentGuidanceFailures(root), [])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

void test("reports a required route removed from the root map", () => {
  const root = createFixture()

  try {
    const rootMapPath = path.join(root, "AGENTS.md")
    const missingRoute = "docs/harness/testing.md"
    const rootMap = requiredRootAgentRoutes
      .filter((route) => route !== missingRoute)
      .map((route) => `- [${route}](${route})`)
      .join("\n")
    writeFileSync(rootMapPath, rootMap)

    assert.ok(
      collectAgentGuidanceFailures(root).includes(
        `AGENTS.md is missing required route ${missingRoute}.`
      )
    )
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

void test("reports broken local links in detailed guidance", () => {
  const root = createFixture()

  try {
    const detailedPath = path.join(root, "docs/harness/agent-guidance.md")
    writeFileSync(
      detailedPath,
      [
        "# Detailed guidance",
        "",
        "[Root map](../../AGENTS.md)",
        "[Missing](./missing.md)",
        "",
        "## Change Routing",
        "",
        "## Operating Rules",
        "",
        "## When Adding Harness Behavior",
        "",
      ].join("\n")
    )

    assert.ok(
      collectAgentGuidanceFailures(root).includes(
        "docs/harness/agent-guidance.md links to missing local target ./missing.md."
      )
    )
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
