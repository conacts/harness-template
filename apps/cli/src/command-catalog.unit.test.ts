import { Command } from "commander"
import { describe, expect, it } from "vitest"

import { collectCliCommandCatalog } from "./command-catalog.js"
import { createProgram } from "./create-program.js"

describe("CLI command catalog", () => {
  it("derives product commands, including nested groups, from the Commander registry", () => {
    const catalog = collectCliCommandCatalog(createProgram())

    expect(catalog).toContainEqual({
      command: "connectors artifacts materialize",
      owner: "@repo/connectors",
      scope: "product",
    })
    expect(catalog).toContainEqual({
      command: "documents create",
      owner: "@repo/documents",
      scope: "product",
    })
    expect(catalog).toContainEqual({
      command: "workspaces update",
      owner: "@repo/workspaces",
      scope: "product",
    })
  })

  it("classifies every current non-product application command", () => {
    const catalog = collectCliCommandCatalog(createProgram())

    expect(catalog).toContainEqual({ command: "health", scope: "system" })
    expect(catalog).toContainEqual({ command: "api-keys create", scope: "auth-local" })
    expect(catalog).toContainEqual({
      command: "examples cleanup-artifact-workflow",
      scope: "out-of-action-scope",
    })
    expect(
      new Set(catalog.filter((entry) => entry.scope !== "product").map((entry) => entry.scope))
    ).toEqual(new Set(["auth-local", "out-of-action-scope", "system"]))
    expect(
      catalog.every((entry) => entry.scope === "product" || !Object.hasOwn(entry, "owner"))
    ).toBe(true)
  })

  it("fails when a registered command has no deliberate classification", () => {
    const program = new Command().name("test-cli")
    program.command("mystery")

    expect(() => collectCliCommandCatalog(program)).toThrow(
      "Unclassified CLI command: mystery. Classify its root command before publishing it."
    )
  })
})
