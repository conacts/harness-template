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
        " 13 node /repo/node_modules/portless/dist/cli.js email.agent -- pnpm dev",
        " 14 node /repo/node_modules/portless/dist/cli.js proxy start --foreground",
        " 15 node /other/node_modules/portless/dist/cli.js api.agent -- pnpm dev",
        " 16 node /repo/node_modules/next/dist/bin/next dev",
      ].join("\n"),
      repoRoot: "/repo",
      serviceNames: ["api.agent", "web.agent", "email.agent", "studio.agent"],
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
      {
        command:
          "node /repo/node_modules/portless/dist/cli.js email.agent -- pnpm dev",
        pid: 13,
      },
    ])
  })
})
