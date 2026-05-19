import { describe, expect, it } from "vitest"

import { findPortlessDevProcesses } from "./dev-cleanup.js"

describe("findPortlessDevProcesses", () => {
  it("matches only current repo portless service processes", () => {
    const matches = findPortlessDevProcesses({
      currentPid: 10,
      psOutput: [
        " 10 node /repo/node_modules/portless/dist/cli.js api.agent -- pnpm dev",
        " 11 node /repo/node_modules/portless/dist/cli.js api.agent -- pnpm dev",
        " 12 node /repo/node_modules/portless/dist/cli.js web.agent -- pnpm dev",
        " 13 node /repo/node_modules/portless/dist/cli.js proxy start --foreground",
        " 14 node /other/node_modules/portless/dist/cli.js api.agent -- pnpm dev",
        " 15 node /repo/node_modules/next/dist/bin/next dev",
      ].join("\n"),
      repoRoot: "/repo",
      serviceNames: ["api.agent", "web.agent", "studio.agent"],
    })

    expect(matches).toEqual([
      {
        command:
          "node /repo/node_modules/portless/dist/cli.js api.agent -- pnpm dev",
        pid: 11,
      },
      {
        command:
          "node /repo/node_modules/portless/dist/cli.js web.agent -- pnpm dev",
        pid: 12,
      },
    ])
  })
})
