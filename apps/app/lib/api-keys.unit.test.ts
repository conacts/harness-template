import { describe, expect, it, vi } from "vitest"

import {
  createOrganizationApiKey,
  loadOrganizationApiKeys,
  revokeOrganizationApiKey,
  updateOrganizationApiKey,
} from "./api-keys"
import { composeApiKeyPermissionSet, readApiKeyPermissionSelection } from "./api-key-permissions"

const metadata = {
  configId: "org_test" as const,
  createdAt: "2026-07-21T06:00:00.000Z",
  enabled: true,
  expiresAt: "2026-08-20T06:00:00.000Z",
  id: "key_123",
  lastRequest: null,
  name: "CI key",
  permissions: { organization: ["read"] },
  prefix: "org_test_abcd",
  updatedAt: "2026-07-21T06:00:00.000Z",
}

describe("API key settings data", () => {
  it.each([
    ["read", "read"],
    ["create", "write"],
    ["update", "write"],
    ["delete", "write"],
  ])("adds the route prerequisite for workspace:%s", (workspaceAction, organizationAction) => {
    expect(composeApiKeyPermissionSet(new Set([`workspace:${workspaceAction}`]))).toEqual({
      organization: [organizationAction],
      workspace: [workspaceAction],
    })
  })

  it("keeps unselected workspace capabilities out of the grant", () => {
    expect(composeApiKeyPermissionSet(new Set(["organization:read", "workspace:create"]))).toEqual({
      organization: ["read", "write"],
      workspace: ["create"],
    })
  })

  it("restores only product-selectable permissions from a normalized grant", () => {
    expect(
      readApiKeyPermissionSelection({
        organization: ["read", "write"],
        workspace: ["create", "read"],
      })
    ).toEqual(new Set(["organization:read", "workspace:create", "workspace:read"]))
  })

  it("fails closed when a selection is outside the shared issuance vocabulary", () => {
    expect(composeApiKeyPermissionSet(new Set(["document:read"]))).toEqual({})
    expect(composeApiKeyPermissionSet(new Set(["workspace:publish"]))).toEqual({})
  })

  it("loads only validated redacted metadata with the forwarded browser session", async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json({ apiKeys: [metadata], total: 1 }))

    await expect(
      loadOrganizationApiKeys("session=cookie", {
        apiUrl: "https://api.example.test",
        fetch: request,
      })
    ).resolves.toEqual({ apiKeys: [metadata], status: "ready" })
    expect(request).toHaveBeenCalledWith(
      new URL("https://api.example.test/api-keys"),
      expect.objectContaining({ headers: { cookie: "session=cookie" } })
    )
  })

  it("submits normalized creation fields and returns the one-time secret", async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json({ ...metadata, key: "org_test_secret" }, { status: 201 }))

    await expect(
      createOrganizationApiKey(
        {
          configId: "org_test",
          expiresIn: 2_592_000,
          name: "  CI key  ",
          permissions: { organization: ["read"] },
        },
        request
      )
    ).resolves.toMatchObject({
      status: "success",
      value: { id: "key_123", key: "org_test_secret" },
    })
    expect(request).toHaveBeenCalledWith(
      "/api/product/api-keys",
      expect.objectContaining({
        body: expect.stringContaining('"name":"CI key"'),
        credentials: "same-origin",
        method: "POST",
      })
    )
  })

  it("does not submit empty permission grants and maps revoke authorization failures", async () => {
    const request = vi.fn<typeof fetch>()

    await expect(
      createOrganizationApiKey(
        {
          configId: "org_test",
          expiresIn: 2_592_000,
          name: "No permissions",
          permissions: {},
        },
        request
      )
    ).resolves.toMatchObject({ status: "validation" })
    expect(request).not.toHaveBeenCalled()

    request.mockResolvedValue(new Response(null, { status: 403 }))
    await expect(revokeOrganizationApiKey("key_123", request)).resolves.toMatchObject({
      status: "authorization",
    })
    expect(request).toHaveBeenCalledWith(
      "/api/product/api-keys/key_123/revoke",
      expect.objectContaining({ credentials: "same-origin", method: "POST" })
    )
  })

  it("does not submit resources or actions outside the organization-key grant vocabulary", async () => {
    const request = vi.fn<typeof fetch>()

    await expect(
      createOrganizationApiKey(
        {
          configId: "org_test",
          expiresIn: 2_592_000,
          name: "Unsupported grant",
          permissions: { document: ["read"] },
        },
        request
      )
    ).resolves.toMatchObject({ status: "validation" })
    await expect(
      createOrganizationApiKey(
        {
          configId: "org_test",
          expiresIn: 2_592_000,
          name: "Unsupported action",
          permissions: { organization: ["delete"] },
        },
        request
      )
    ).resolves.toMatchObject({ status: "validation" })
    expect(request).not.toHaveBeenCalled()
  })

  it("submits only validated API key update fields through PATCH", async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json({ ...metadata, name: "Renamed key" }))

    await expect(
      updateOrganizationApiKey(
        " key_123 ",
        {
          name: "  Renamed key  ",
          permissions: { workspace: ["read"] },
        },
        request
      )
    ).resolves.toMatchObject({
      status: "success",
      value: { id: "key_123", name: "Renamed key" },
    })
    expect(request).toHaveBeenCalledWith(
      "/api/product/api-keys/key_123",
      expect.objectContaining({
        body: JSON.stringify({
          name: "Renamed key",
          permissions: { workspace: ["read"] },
        }),
        credentials: "same-origin",
        method: "PATCH",
      })
    )
  })

  it("rejects empty or unsupported API key updates before dispatch", async () => {
    const request = vi.fn<typeof fetch>()

    await expect(updateOrganizationApiKey("key_123", {}, request)).resolves.toMatchObject({
      status: "validation",
    })
    await expect(
      updateOrganizationApiKey("key_123", { permissions: { workspace: ["publish"] } }, request)
    ).resolves.toMatchObject({ status: "validation" })
    expect(request).not.toHaveBeenCalled()
  })

  it("strips an unexpected raw secret from list responses", async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json({ apiKeys: [{ ...metadata, key: "leaked" }], total: 1 }))

    await expect(
      loadOrganizationApiKeys("session=cookie", {
        apiUrl: "https://api.example.test",
        fetch: request,
      })
    ).resolves.toEqual({ apiKeys: [metadata], status: "ready" })
  })
})
