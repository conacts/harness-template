import { describe, expect, it } from "vitest"

import { findDependencyPaths } from "./dependency-graph.js"

describe("production dependency graph", () => {
  it("finds a server package materialized through a transitive dependency", () => {
    const graph = [
      {
        name: "@repo/api-client",
        unsavedDependencies: {
          "@repo/runtime-bridge": {
            dependencies: {
              "@repo/api": {
                version: "link:node_modules/.pnpm/@repo+api/node_modules/@repo/api",
              },
            },
          },
        },
      },
    ]

    expect(findDependencyPaths(graph, "@repo/api")).toEqual(["@repo/runtime-bridge -> @repo/api"])
  })

  it("ignores development-only dependency sections", () => {
    const graph = [
      {
        name: "@repo/api-client",
        devDependencies: {
          "@repo/api": {
            version: "link:../api",
          },
        },
        unsavedDependencies: {
          effect: {
            version: "4.0.0-beta.69",
          },
        },
      },
    ]

    expect(findDependencyPaths(graph, "@repo/api")).toEqual([])
  })
})
