import { describe, expect, it } from "vitest"

import {
  resolveRelatedProjectUrl,
  resolveRelatedProjectUrls,
  resolveVercelSelfUrl,
  toVercelHttpsUrl,
} from "./vercel.js"
import { getDeploymentRuntime, isDeploymentRuntime, isVercelRuntime } from "./runtime.js"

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

  it("uses an explicit runtime instead of inferred platform markers", () => {
    expect(isVercelRuntime({ DEPLOYMENT_RUNTIME: "self-hosted", VERCEL: "1" })).toBe(false)
    expect(isVercelRuntime({ DEPLOYMENT_RUNTIME: "vercel" })).toBe(true)
  })
})

describe("getDeploymentRuntime", () => {
  it("preserves local and inferred Vercel behavior", () => {
    expect(getDeploymentRuntime({})).toEqual({ kind: "local" })
    expect(getDeploymentRuntime({ VERCEL: "1" })).toEqual({ kind: "vercel" })
  })

  it("classifies an explicit self-hosted deployment", () => {
    expect(getDeploymentRuntime({ DEPLOYMENT_RUNTIME: "self-hosted" })).toEqual({
      kind: "self-hosted",
    })
    expect(isDeploymentRuntime({ DEPLOYMENT_RUNTIME: "self-hosted" })).toBe(true)
  })

  it("lets an explicit runtime override platform inference", () => {
    expect(getDeploymentRuntime({ DEPLOYMENT_RUNTIME: "local", VERCEL: "1" })).toEqual({
      kind: "local",
    })
    expect(getDeploymentRuntime({ DEPLOYMENT_RUNTIME: "vercel" })).toEqual({ kind: "vercel" })
  })

  it("rejects unsupported runtime values", () => {
    expect(() => getDeploymentRuntime({ DEPLOYMENT_RUNTIME: "remote" })).toThrow(
      'Invalid DEPLOYMENT_RUNTIME "remote". Expected local, self-hosted, or vercel.'
    )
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

describe("resolveRelatedProjectUrls", () => {
  it("returns only the configured related project's preview aliases and fallback", () => {
    const unrelatedProject = {
      project: {
        id: "prj_unrelated",
        name: "unrelated-app",
      },
      production: {},
      preview: {
        branch: "unrelated-app-git-feature-example.vercel.app",
      },
    }

    expect(
      resolveRelatedProjectUrls({
        fallbackUrl: "https://api-fallback.example.com",
        projectName: "harness-template-api",
        projects: [...relatedProjects, unrelatedProject],
        vercelEnv: "preview",
      })
    ).toEqual([
      "https://api-staging.example.com",
      "https://harness-template-api-git-feature-example.vercel.app",
      "https://api-fallback.example.com",
    ])
  })

  it("deduplicates matching deployment aliases", () => {
    expect(
      resolveRelatedProjectUrls({
        fallbackUrl: "https://api-staging.example.com",
        projectName: "harness-template-api",
        projects: relatedProjects,
        vercelEnv: "preview",
      })
    ).toEqual([
      "https://api-staging.example.com",
      "https://harness-template-api-git-feature-example.vercel.app",
    ])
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
