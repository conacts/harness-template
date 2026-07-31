import { describe, expect, it, vi } from "vitest"

import {
  createOrganization,
  createOrganizationSlug,
  shouldReconcileOrganizationCreation,
} from "./organization-creation"

describe("organization creation", () => {
  it.each([
    ["Harness Operations", "harness-operations"],
    ["  Café & Co.  ", "cafe-co"],
    ["One---Two", "one-two"],
  ])("derives the organization URL for %s", (name, expected) => {
    expect(createOrganizationSlug(name)).toBe(expected)
  })

  it("creates and activates an organization through the same-origin Better Auth boundary", async () => {
    const request = vi.fn<typeof fetch>(async () =>
      Response.json({ id: "org_123", name: "Harness Operations" })
    )

    const result = await createOrganization(
      { name: "  Harness Operations  ", slug: "HARNESS-OPERATIONS" },
      request
    )

    expect(result).toEqual({ status: "success" })
    expect(request).toHaveBeenCalledWith("/api/auth/organization/create", {
      body: JSON.stringify({
        keepCurrentActiveOrganization: false,
        name: "Harness Operations",
        slug: "harness-operations",
      }),
      credentials: "same-origin",
      headers: {
        "content-type": "application/json",
      },
      method: "POST",
    })
  })

  it("rejects invalid values before making a request", async () => {
    const request = vi.fn<typeof fetch>()

    const result = await createOrganization({ name: "", slug: "not valid" }, request)

    expect(result).toEqual({
      message: "Enter an organization name.",
      status: "validation",
    })
    expect(request).not.toHaveBeenCalled()
  })

  it("returns a useful conflict without exposing provider details", async () => {
    const result = await createOrganization(
      { name: "Harness Operations", slug: "harness-operations" },
      async () =>
        Response.json(
          {
            code: "ORGANIZATION_ALREADY_EXISTS",
            message: "provider persistence detail",
          },
          { status: 400 }
        )
    )

    expect(result).toEqual({
      message: "That organization URL is already in use. Choose another.",
      status: "validation",
    })
  })

  it.each([
    [
      401,
      {
        message: "Your session expired. Sign in again, then retry.",
        status: "authorization",
      },
    ],
    [
      403,
      {
        message: "This account is not allowed to create another organization.",
        status: "authorization",
      },
    ],
    [
      500,
      {
        message:
          "We could not confirm whether the organization was created. Check the refreshed page before trying again.",
        status: "uncertain",
      },
    ],
    [
      429,
      {
        message: "Organization creation is temporarily unavailable. Try again.",
        status: "failure",
      },
    ],
  ] as const)("maps an HTTP %s response to a stable result", async (status, expected) => {
    const result = await createOrganization(
      { name: "Harness Operations", slug: "harness-operations" },
      async () => Response.json({ detail: "redacted" }, { status })
    )

    expect(result).toEqual(expected)
  })

  it("maps network failures without throwing", async () => {
    const result = await createOrganization(
      { name: "Harness Operations", slug: "harness-operations" },
      async () => {
        throw new Error("offline")
      }
    )

    expect(result).toEqual({
      message:
        "We could not confirm whether the organization was created. Check the refreshed page before trying again.",
      status: "uncertain",
    })
  })

  it.each([
    [{ status: "success" }, true],
    [
      {
        message:
          "We could not confirm whether the organization was created. Check the refreshed page before trying again.",
        status: "uncertain",
      },
      true,
    ],
    [
      {
        message: "Check the organization details and try again.",
        status: "validation",
      },
      false,
    ],
  ] as const)("reconciles the application context for %s results", (result, expected) => {
    expect(shouldReconcileOrganizationCreation(result)).toBe(expected)
  })
})
