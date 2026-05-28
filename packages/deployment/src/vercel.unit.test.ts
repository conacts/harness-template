import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { describe, expect, it } from "vitest"

import {
  getDeploymentRuntime,
  isVercelRuntime,
  resolveRelatedProjectUrl,
  resolveVercelSelfUrl,
  shouldUseHarnessRuntimeEnv,
  toVercelHttpsUrl,
} from "./vercel.js"

const relatedProjects = [
  {
    project: {
      id: "prj_api",
      name: "harness-template-api",
    },
    production: {
      alias: "api.example.com",
      url: "harness-template-api-production.vercel.app",
    },
    preview: {
      branch: "harness-template-api-git-feature-example.vercel.app",
      customEnvironment: "api-staging.example.com",
    },
  },
]

const packageDirectory = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(packageDirectory, "../../..")

function readVercelIgnoreCommand(app: "api" | "app") {
  const config = JSON.parse(readFileSync(resolve(repoRoot, `apps/${app}/vercel.json`), "utf8")) as {
    ignoreCommand?: string
  }

  if (!config.ignoreCommand) {
    throw new Error(`apps/${app}/vercel.json is missing ignoreCommand`)
  }

  return config.ignoreCommand.replace("HEAD^ HEAD", "HEAD HEAD")
}

function expectIgnoreCommandSucceeds(command: string, cwd: string) {
  const result = spawnSync("sh", ["-c", command], {
    cwd,
    encoding: "utf8",
  })

  expect(result, `${cwd}\nstderr: ${result.stderr}\nstdout: ${result.stdout}`).toMatchObject({
    status: 0,
  })
}

describe("toVercelHttpsUrl", () => {
  it("normalizes Vercel host values into origins", () => {
    expect(toVercelHttpsUrl("api.example.com")).toBe("https://api.example.com")
    expect(toVercelHttpsUrl("https://api.example.com/")).toBe("https://api.example.com")
  })
})

describe("isVercelRuntime", () => {
  it("recognizes Vercel system env", () => {
    expect(isVercelRuntime({})).toBe(false)
    expect(isVercelRuntime({ VERCEL: "1" })).toBe(true)
    expect(isVercelRuntime({ VERCEL_ENV: "preview" })).toBe(true)
    expect(isVercelRuntime({ VERCEL_RELATED_PROJECTS: "[]" })).toBe(true)
    expect(isVercelRuntime({ VERCEL_URL: "example.vercel.app" })).toBe(true)
  })
})

describe("getDeploymentRuntime", () => {
  it("classifies local and Vercel runtimes", () => {
    expect(getDeploymentRuntime({})).toEqual({ kind: "local" })
    expect(getDeploymentRuntime({ VERCEL: "1" })).toEqual({ kind: "vercel" })
  })
})

describe("shouldUseHarnessRuntimeEnv", () => {
  it("uses generated harness env locally and platform env on Vercel", () => {
    expect(shouldUseHarnessRuntimeEnv({})).toBe(true)
    expect(shouldUseHarnessRuntimeEnv({ VERCEL: "1" })).toBe(false)
  })
})

describe("resolveRelatedProjectUrl", () => {
  it("uses the production alias for production deployments", () => {
    expect(
      resolveRelatedProjectUrl({
        fallbackUrl: "https://api-fallback.example.com",
        projectName: "harness-template-api",
        projects: relatedProjects,
        vercelEnv: "production",
      })
    ).toBe("https://api.example.com")
  })

  it("uses the custom environment preview alias before the branch alias", () => {
    expect(
      resolveRelatedProjectUrl({
        fallbackUrl: "https://api-fallback.example.com",
        projectName: "harness-template-api",
        projects: relatedProjects,
        vercelEnv: "preview",
      })
    ).toBe("https://api-staging.example.com")
  })

  it("falls back to the explicit env URL when related project data is unavailable", () => {
    expect(
      resolveRelatedProjectUrl({
        fallbackUrl: "api-fallback.example.com",
        projectName: "missing-api",
        projects: relatedProjects,
        vercelEnv: "preview",
      })
    ).toBe("api-fallback.example.com")
  })
})

describe("resolveVercelSelfUrl", () => {
  it("keeps explicit fallback URLs unchanged as the stable self origin", () => {
    expect(
      resolveVercelSelfUrl({
        env: {
          VERCEL_ENV: "preview",
          VERCEL_URL: "api-git-feature.vercel.app",
        },
        fallbackUrl: "api-staging.example.com",
      })
    ).toBe("api-staging.example.com")
  })

  it("uses VERCEL_URL when no explicit fallback is present", () => {
    expect(
      resolveVercelSelfUrl({
        env: {
          VERCEL_ENV: "preview",
          VERCEL_URL: "api-git-feature.vercel.app",
        },
      })
    ).toBe("https://api-git-feature.vercel.app")
  })
})

describe("deployable app Vercel ignore commands", () => {
  it("can run from the repository root or app roots", () => {
    for (const app of ["api", "app"] as const) {
      const command = readVercelIgnoreCommand(app)

      expectIgnoreCommandSucceeds(command, repoRoot)
      expectIgnoreCommandSucceeds(command, resolve(repoRoot, `apps/${app}`))
    }
  })
})
