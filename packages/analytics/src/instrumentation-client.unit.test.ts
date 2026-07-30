import { readFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"

import ts from "typescript"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const testState = vi.hoisted(() => ({
  env: {
    NEXT_PUBLIC_POSTHOG_HOST: "https://us.posthog.com",
    NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN: undefined as string | undefined,
    NEXT_PUBLIC_POSTHOG_PROXY_PATH: "/ingest",
  },
  init: vi.fn<
    (projectToken: string, config: { api_host: string; defaults: string; ui_host: string }) => void
  >(),
  moduleLoadFailuresRemaining: 0,
  moduleLoads: 0,
}))

vi.mock("@repo/analytics/env", () => ({
  env: testState.env,
}))

describe("initializeAnalytics", () => {
  beforeEach(() => {
    vi.resetModules()
    testState.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN = undefined
    testState.init.mockReset()
    testState.moduleLoadFailuresRemaining = 0
    testState.moduleLoads = 0
    vi.doMock("posthog-js", () => {
      testState.moduleLoads += 1

      if (testState.moduleLoadFailuresRemaining > 0) {
        testState.moduleLoadFailuresRemaining -= 1
        throw new Error("PostHog chunk failed to load")
      }

      return {
        posthog: {
          init: testState.init,
        },
      }
    })
  })

  afterEach(() => {
    vi.doUnmock("posthog-js")
    vi.useRealTimers()
    vi.unstubAllEnvs()
  })

  it("does not load PostHog when the provider is unconfigured", async () => {
    const { initializeAnalytics } = await import("./instrumentation-client.js")

    initializeAnalytics()

    expect(testState.moduleLoads).toBe(0)
    expect(testState.init).not.toHaveBeenCalled()
  })

  it("loads and initializes PostHog once with the existing client configuration", async () => {
    testState.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN = "phc_test"
    const { initializeAnalytics } = await import("./instrumentation-client.js")

    initializeAnalytics()
    initializeAnalytics()

    await vi.waitFor(() => {
      expect(testState.init).toHaveBeenCalledTimes(1)
    })
    expect(testState.moduleLoads).toBe(1)
    expect(testState.init).toHaveBeenCalledWith("phc_test", {
      api_host: "/ingest",
      ui_host: "https://us.posthog.com",
      defaults: "2026-01-30",
    })

    initializeAnalytics()
    expect(testState.init).toHaveBeenCalledTimes(1)
  })

  it("automatically retries initialization after a deferred PostHog load fails", async () => {
    vi.useFakeTimers()
    testState.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN = "phc_test"
    testState.moduleLoadFailuresRemaining = 1
    const { initializeAnalytics } = await import("./instrumentation-client.js")

    initializeAnalytics()

    await vi.runAllTimersAsync()

    expect(testState.moduleLoads).toBe(2)
    expect(testState.init).toHaveBeenCalledTimes(1)
  })

  it("stops after one automatic retry", async () => {
    vi.useFakeTimers()
    testState.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN = "phc_test"
    testState.moduleLoadFailuresRemaining = 2
    const { initializeAnalytics } = await import("./instrumentation-client.js")

    initializeAnalytics()

    await vi.runAllTimersAsync()

    expect(testState.moduleLoads).toBe(2)
    expect(testState.init).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe("client instrumentation module graph", () => {
  it("keeps PostHog behind one dynamic import", async () => {
    const sourcePath = fileURLToPath(new URL("./instrumentation-client.ts", import.meta.url))
    const source = await readFile(sourcePath, "utf8")
    const sourceFile = ts.createSourceFile(
      sourcePath,
      source,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TS
    )
    const staticDependencies: string[] = []
    const dynamicDependencies: string[] = []

    const visit = (node: ts.Node) => {
      const [dynamicImportSpecifier] = ts.isCallExpression(node) ? node.arguments : []

      if (
        (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
        node.moduleSpecifier !== undefined &&
        ts.isStringLiteral(node.moduleSpecifier)
      ) {
        staticDependencies.push(node.moduleSpecifier.text)
      }

      if (
        ts.isCallExpression(node) &&
        node.expression.kind === ts.SyntaxKind.ImportKeyword &&
        node.arguments.length === 1 &&
        dynamicImportSpecifier !== undefined &&
        ts.isStringLiteral(dynamicImportSpecifier)
      ) {
        dynamicDependencies.push(dynamicImportSpecifier.text)
      }

      ts.forEachChild(node, visit)
    }

    visit(sourceFile)

    expect(staticDependencies).not.toContain("posthog-js")
    expect(dynamicDependencies).toEqual(["posthog-js"])
  })
})
