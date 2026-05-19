import { describe, expect, it } from "vitest"

import { resolveRelatedProjectUrl, resolveVercelSelfUrl, toHttpsUrl } from "./vercel.js"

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

describe("toHttpsUrl", () => {
  it("normalizes Vercel host values into origins", () => {
    expect(toHttpsUrl("api.example.com")).toBe("https://api.example.com")
    expect(toHttpsUrl("https://api.example.com/")).toBe("https://api.example.com")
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
        fallbackUrl: "https://api-fallback.example.com",
        projectName: "missing-api",
        projects: relatedProjects,
        vercelEnv: "preview",
      })
    ).toBe("https://api-fallback.example.com")
  })
})

describe("resolveVercelSelfUrl", () => {
  it("keeps explicit fallback URLs as the stable self origin", () => {
    expect(
      resolveVercelSelfUrl({
        env: {
          VERCEL_ENV: "preview",
          VERCEL_URL: "api-git-feature.vercel.app",
        },
        fallbackUrl: "https://api-staging.example.com",
      })
    ).toBe("https://api-staging.example.com")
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
