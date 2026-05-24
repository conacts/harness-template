import { describe, expect, it } from "vitest"

import { findHarnessPortListenerProcesses, findPortlessDevProcesses } from "./dev-cleanup.js"

describe("findPortlessDevProcesses", () => {
  it("matches only current repo portless service processes", () => {
    const matches = findPortlessDevProcesses({
      currentPid: 10,
      psOutput: [
        " 10 node /repo/node_modules/portless/dist/cli.js api.agent -- pnpm dev",
        " 11 node /repo/node_modules/portless/dist/cli.js api.agent -- pnpm dev",
        " 12 node /repo/node_modules/portless/dist/cli.js web.agent -- pnpm dev",
        " 13 node /repo/node_modules/portless/dist/cli.js email.agent -- pnpm dev",
        " 14 node /repo/node_modules/portless/dist/cli.js ai.agent -- pnpm dev",
        " 15 node /repo/node_modules/portless/dist/cli.js proxy start --foreground",
        " 16 node /other/node_modules/portless/dist/cli.js api.agent -- pnpm dev",
        " 17 node /repo/node_modules/next/dist/bin/next dev",
      ].join("\n"),
      repoRoot: "/repo",
      serviceNames: ["api.agent", "web.agent", "email.agent", "ai.agent", "studio.agent"],
    })

    expect(matches).toEqual([
      {
        command: "node /repo/node_modules/portless/dist/cli.js api.agent -- pnpm dev",
        pid: 11,
      },
      {
        command: "node /repo/node_modules/portless/dist/cli.js web.agent -- pnpm dev",
        pid: 12,
      },
      {
        command: "node /repo/node_modules/portless/dist/cli.js email.agent -- pnpm dev",
        pid: 13,
      },
      {
        command: "node /repo/node_modules/portless/dist/cli.js ai.agent -- pnpm dev",
        pid: 14,
      },
    ])
  })
})

describe("findHarnessPortListenerProcesses", () => {
  it("matches listeners on derived harness ports", () => {
    const matches = findHarnessPortListenerProcesses({
      currentPid: 10,
      listenersByPort: new Map([
        [4231, [10, 11]],
        [3940, [12]],
      ]),
      psOutput: [
        " 10 node current.js",
        " 11 node /repo/apps/api/.output/server/index.mjs",
        " 12 next-server (v16.2.6)",
        " 13 python -m http.server 3940",
      ].join("\n"),
      repoRoot: "/repo",
    })

    expect(matches).toEqual([
      {
        command: "node /repo/apps/api/.output/server/index.mjs",
        pid: 11,
        port: 4231,
      },
    ])
  })

  it("skips port listeners that are not current-repo harness services", () => {
    const matches = findHarnessPortListenerProcesses({
      currentPid: 10,
      listenersByPort: new Map([[4231, [11, 12, 13]]]),
      psOutput: [
        " 11 node /other/apps/api/.output/server/index.mjs",
        " 12 node /repo/scripts/custom-server.js",
        " 13 node /repo/apps/api/.output/server/index.mjs",
      ].join("\n"),
      repoRoot: "/repo",
    })

    expect(matches).toEqual([
      {
        command: "node /repo/apps/api/.output/server/index.mjs",
        pid: 13,
        port: 4231,
      },
    ])
  })
})
