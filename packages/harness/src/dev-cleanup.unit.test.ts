import { describe, expect, it } from "vitest"

import {
  findHarnessPortListenerProcesses,
  findPortlessDevProcesses,
  findStaleProjectPortlessAliases,
  getHarnessDevCleanupPorts,
  selectDevProcessKillTargets,
} from "./dev-cleanup.js"

describe("selectDevProcessKillTargets", () => {
  it("stops each owned supervisor group once without signaling the cleanup group", () => {
    expect(
      selectDevProcessKillTargets({
        currentProcessGroupId: 90,
        processGroupsByPid: new Map([
          [
            11,
            {
              id: 100,
              leaderArgv: [
                process.execPath,
                "/repo/scripts/dev-supervisor.mjs",
                "service-group",
                "dev:services",
              ],
              leaderOpenFiles: [],
            },
          ],
          [
            12,
            {
              id: 100,
              leaderArgv: [
                process.execPath,
                "/repo/scripts/dev-supervisor.mjs",
                "service-group",
                "dev:services",
              ],
              leaderOpenFiles: [],
            },
          ],
          [
            13,
            {
              id: 90,
              leaderArgv: [
                process.execPath,
                "/repo/scripts/dev-supervisor.mjs",
                "service-group",
                "dev:services",
              ],
              leaderOpenFiles: [],
            },
          ],
          [14, { id: 110, leaderArgv: ["sh", "-c", "pnpm dev:services"], leaderOpenFiles: [] }],
        ]),
        processes: [
          { command: "app", pid: 11 },
          { command: "web", pid: 12 },
          { command: "proxy", pid: 13 },
          { command: "api", pid: 14 },
          { command: "email", pid: 15 },
        ],
        repoRoot: "/repo",
      })
    ).toEqual([-100, 13, 14, 15])
  })

  it("falls back to leaf processes when exact supervisor argv is unavailable or wrapped", () => {
    expect(
      selectDevProcessKillTargets({
        processGroupsByPid: new Map([
          [11, { id: 100, leaderArgv: null, leaderOpenFiles: [] }],
          [
            12,
            {
              id: 110,
              leaderArgv: [
                "bash",
                "-c",
                `${process.execPath} /repo/scripts/dev-supervisor.mjs service-group dev:services; wait`,
              ],
              leaderOpenFiles: [],
            },
          ],
          [
            13,
            {
              id: 120,
              leaderArgv: [
                process.execPath,
                "/repo/scripts/dev-supervisor.mjs",
                "service-group",
                "dev:services",
                "unexpected",
              ],
              leaderOpenFiles: [],
            },
          ],
        ]),
        processes: [
          { command: "app", pid: 11 },
          { command: "web", pid: 12 },
          { command: "api", pid: 13 },
        ],
        repoRoot: "/repo",
      })
    ).toEqual([11, 12, 13])
  })

  it("accepts only a current-repository supervisor record held by the group leader", () => {
    expect(
      selectDevProcessKillTargets({
        processGroupsByPid: new Map([
          [
            11,
            {
              id: 100,
              leaderArgv: null,
              leaderOpenFiles: ["/repo/.harness/private/dev-supervisor-dev-services.owner"],
            },
          ],
          [
            12,
            {
              id: 110,
              leaderArgv: null,
              leaderOpenFiles: ["/other/.harness/private/dev-supervisor-dev-services.owner"],
            },
          ],
        ]),
        processes: [
          { command: "app", pid: 11 },
          { command: "web", pid: 12 },
        ],
        repoRoot: "/repo",
      })
    ).toEqual([-100, 12])
  })

  it("stops a recorded supervisor group when Portless uses a nested process group", () => {
    expect(
      selectDevProcessKillTargets({
        processGroupsByPid: new Map([
          [11, { id: 200, leaderArgv: ["portless", "service"], leaderOpenFiles: [] }],
        ]),
        processes: [{ command: "portless app", pid: 11 }],
        recordedSupervisorGroups: [
          {
            id: 100,
            leaderArgv: [
              process.execPath,
              "/repo/scripts/dev-supervisor.mjs",
              "service-group",
              "dev:services",
            ],
            leaderOpenFiles: [],
          },
        ],
        repoRoot: "/repo",
      })
    ).toEqual([-100, 11])
  })
})

describe("getHarnessDevCleanupPorts", () => {
  it("includes the isolated Portless proxy and Studio bridge ports", () => {
    const ports = getHarnessDevCleanupPorts({
      resources: {
        services: {
          api: { port: 4231 },
          app: { port: 3733 },
          web: { port: 7271 },
          email: { port: 6070 },
          studio: { port: 5494 },
        },
        portlessProxyPort: 1864,
        studioBridgePort: 55284,
      },
    })

    expect(ports).toEqual([4231, 3733, 7271, 6070, 5494, 1864, 55284])
  })

  it("does not scan the same port twice when ports collide", () => {
    const ports = getHarnessDevCleanupPorts({
      resources: {
        services: {
          api: { port: 4231 },
          app: { port: 3733 },
          web: { port: 7271 },
          email: { port: 6070 },
          studio: { port: 55284 },
        },
        portlessProxyPort: 55284,
        studioBridgePort: 55284,
      },
    })

    expect(ports).toEqual([4231, 3733, 7271, 6070, 55284])
  })
})

describe("findPortlessDevProcesses", () => {
  it("matches only current repo portless service processes", () => {
    const matches = findPortlessDevProcesses({
      currentPid: 10,
      psOutput: [
        " 10 node /repo/node_modules/portless/dist/cli.js api.agent -- pnpm dev",
        " 11 node /repo/node_modules/portless/dist/cli.js api.agent -- pnpm dev",
        " 12 node /repo/node_modules/portless/dist/cli.js app.agent -- pnpm dev",
        " 13 node /repo/node_modules/portless/dist/cli.js web.agent -- pnpm dev",
        " 14 node /repo/node_modules/portless/dist/cli.js proxy start --foreground",
        " 15 node /other/node_modules/portless/dist/cli.js api.agent -- pnpm dev",
        " 16 node /repo/node_modules/next/dist/bin/next dev",
      ].join("\n"),
      repoRoot: "/repo",
      serviceNames: ["api.agent", "app.agent", "web.agent", "email.agent", "studio.agent"],
    })

    expect(matches).toEqual([
      {
        command: "node /repo/node_modules/portless/dist/cli.js api.agent -- pnpm dev",
        pid: 11,
      },
      {
        command: "node /repo/node_modules/portless/dist/cli.js app.agent -- pnpm dev",
        pid: 12,
      },
      {
        command: "node /repo/node_modules/portless/dist/cli.js web.agent -- pnpm dev",
        pid: 13,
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

  it("matches the Drizzle Studio bridge listener", () => {
    const matches = findHarnessPortListenerProcesses({
      currentPid: 10,
      listenersByPort: new Map([[55284, [14]]]),
      psOutput:
        " 14 node /repo/node_modules/.pnpm/drizzle-kit/bin.cjs studio --config drizzle.config.ts --port 55284",
      repoRoot: "/repo",
    })

    expect(matches).toEqual([
      {
        command:
          "node /repo/node_modules/.pnpm/drizzle-kit/bin.cjs studio --config drizzle.config.ts --port 55284",
        pid: 14,
        port: 55284,
      },
    ])
  })

  it("matches the isolated Portless proxy listener", () => {
    const matches = findHarnessPortListenerProcesses({
      currentPid: 10,
      listenersByPort: new Map([[1864, [15]]]),
      psOutput: " 15 node /repo/node_modules/portless/dist/cli.js proxy start --https -p 1864",
      repoRoot: "/repo",
    })

    expect(matches).toEqual([
      {
        command: "node /repo/node_modules/portless/dist/cli.js proxy start --https -p 1864",
        pid: 15,
        port: 1864,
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

describe("findStaleProjectPortlessAliases", () => {
  it("matches legacy project aliases on current worktree service ports", () => {
    const aliases = findStaleProjectPortlessAliases({
      hostnameSuffixes: ["localhost"],
      projectName: "harness-template",
      routesJson: JSON.stringify([
        {
          hostname: "web.4eab-harness-template.localhost",
          pid: 123,
          port: 7271,
        },
        {
          hostname: "harness-template-801cc4.localhost",
          pid: 0,
          port: 7271,
        },
        {
          hostname: "harness-template-801cc4.localhost",
          pid: 0,
          port: 7271,
        },
        {
          hostname: "harness-template-7b4fa1.localhost",
          pid: 0,
          port: 7940,
        },
        {
          hostname: "custom-debug.localhost",
          pid: 0,
          port: 7271,
        },
      ]),
      serviceHosts: ["app.4eab-harness-template.localhost", "web.4eab-harness-template.localhost"],
      servicePorts: [3733, 7271],
    })

    expect(aliases).toEqual(["harness-template-801cc4"])
  })

  it("ignores invalid route state", () => {
    expect(
      findStaleProjectPortlessAliases({
        hostnameSuffixes: ["localhost"],
        projectName: "harness-template",
        routesJson: "{",
        serviceHosts: ["web.4eab-harness-template.localhost"],
        servicePorts: [7271],
      })
    ).toEqual([])
  })
})
