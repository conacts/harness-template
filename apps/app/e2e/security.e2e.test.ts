import { describe, expect, it } from "vitest"
import { z } from "zod"

import { env } from "../env"

const browserSecurityEnvSchema = z.object({
  HARNESS_APP_URL: z.url(),
  HARNESS_WEB_URL: z.url(),
})

describe("browser security baseline", () => {
  it("serves app documents with fresh nonce CSP and a preserved correlation id", async () => {
    const { HARNESS_APP_URL } = browserSecurityEnvSchema.parse(env)
    const firstDocument = await fetchDocument(new URL("/sign-in", HARNESS_APP_URL), {
      "x-request-id": "browser-security-e2e-123",
    })
    const secondDocument = await fetchDocument(new URL("/sign-in", HARNESS_APP_URL))

    expect(firstDocument.response.headers.get("x-request-id")).toBe("browser-security-e2e-123")
    expect(secondDocument.nonce).not.toBe(firstDocument.nonce)
    expectSecureDocument(firstDocument)
    expectSecureDocument(secondDocument)
  })

  it("serves web documents with nonced runtime tags and rejects incompatible request ids", async () => {
    const { HARNESS_WEB_URL } = browserSecurityEnvSchema.parse(env)
    const document = await fetchDocument(new URL("/", HARNESS_WEB_URL), {
      "x-request-id": "browser.review",
    })
    const responseRequestId = document.response.headers.get("x-request-id")

    expect(responseRequestId).toMatch(/^browser-[0-9a-f-]{36}$/)
    expect(responseRequestId).not.toBe("browser.review")
    expectSecureDocument(document)
  })
})

type BrowserDocument = {
  readonly body: string
  readonly nonce: string
  readonly policy: string
  readonly response: Response
}

async function fetchDocument(url: URL, headers?: HeadersInit): Promise<BrowserDocument> {
  const response = await fetch(url, {
    headers,
  })
  const body = await response.text()
  const policy = response.headers.get("content-security-policy") ?? ""
  const nonce = readPolicyNonce(policy)

  return { body, nonce, policy, response }
}

function expectSecureDocument({ body, nonce, policy, response }: BrowserDocument): void {
  expect(response.ok).toBe(true)
  expect(response.headers.get("cache-control")).toContain("no-store")
  expect(response.headers.get("x-content-type-options")).toBe("nosniff")
  expect(response.headers.get("x-frame-options")).toBe("DENY")
  expect(response.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin")
  expect(response.headers.get("permissions-policy")).toContain("camera=()")
  expect(policy).toContain("default-src 'self'")
  expect(policy).toContain(`script-src 'self' 'nonce-${nonce}'`)
  expect(policy).toContain("style-src-attr 'unsafe-inline'")
  expect(policy).toContain("object-src 'none'")
  expect(readPolicyDirective(policy, "script-src")).not.toContain("unsafe-inline")

  const runtimeTags = (body.match(/<(?:script|style)\b[^>]*>/gi) ?? []).filter(
    (tag) => !tag.includes('type="application/ld+json"')
  )

  expect(runtimeTags.length).toBeGreaterThan(0)

  for (const tag of runtimeTags) {
    expect(tag).toContain(`nonce="${nonce}"`)
  }
}

function readPolicyNonce(policy: string): string {
  const nonce = readPolicyDirective(policy, "script-src").match(/'nonce-([^']+)'/)?.[1]

  if (nonce === undefined || nonce.length === 0) {
    throw new Error("Missing nonce in script-src directive.")
  }

  return nonce
}

function readPolicyDirective(policy: string, name: string): string {
  const directive = policy.split("; ").find((candidate) => candidate.startsWith(`${name} `))

  if (directive === undefined || directive.length === 0) {
    throw new Error(`Missing ${name} directive in CSP.`)
  }

  return directive
}
