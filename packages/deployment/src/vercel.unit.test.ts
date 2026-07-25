import { describe, expect, it } from "vitest"

import {
  resolveRelatedProjectUrl,
  resolveRelatedProjectUrls,
  resolveVercelSelfUrl,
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

describe("toVercelHttpsUrl", () => {
  it("normalizes Vercel host values into origins", () => {
    expect(toVercelHttpsUrl("api.example.com")).toBe("https://api.example.com")
    expect(toVercelHttpsUrl("https://api.example.com/")).toBe("https://api.example.com")
  })
})

describe("resolveRelatedProjectUrl", () => {
  it("uses the production alias for production deployments", () => {
    expect(
      resolveRelatedProjectUrl({
        fallbackUrl: "https://api-fallback.example.com",
        projectName: "harness-template-api",
        projects: relatedProjects,
        runtime: { kind: "vercel" },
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
        runtime: { kind: "vercel" },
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
        runtime: { kind: "vercel" },
        vercelEnv: "preview",
      })
    ).toBe("api-fallback.example.com")
  })

  it("does not read Vercel project metadata outside the Vercel runtime", () => {
    expect(
      resolveRelatedProjectUrl({
        fallbackUrl: "http://staging.local:4101",
        projectName: "harness-template-api",
        projects: relatedProjects,
        runtime: { kind: "self-hosted" },
        vercelEnv: "preview",
      })
    ).toBe("http://staging.local:4101")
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
        runtime: { kind: "vercel" },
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
        runtime: { kind: "vercel" },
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
        runtime: { kind: "vercel" },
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
        runtime: { kind: "vercel" },
      })
    ).toBe("https://api-git-feature.vercel.app")
  })

  it("does not use VERCEL_URL outside the Vercel runtime", () => {
    expect(
      resolveVercelSelfUrl({
        env: {
          VERCEL_URL: "stale-api.vercel.app",
        },
        fallbackUrl: "http://staging.local:4101",
        runtime: { kind: "self-hosted" },
      })
    ).toBe("http://staging.local:4101")
  })
})
