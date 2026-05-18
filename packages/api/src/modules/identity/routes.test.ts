import { describe, expect, it, vi } from "vitest"

import { createApiApp } from "../../app.js"

import type { IdentityService } from "./service.js"

const timestamp = "2026-05-18T18:00:00.000Z"
const userId = "00000000-0000-4000-8000-000000000001"
const organizationId = "00000000-0000-4000-8000-000000000010"
const membershipId = "00000000-0000-4000-8000-000000000100"

const user = {
  createdAt: timestamp,
  email: "ada@example.com",
  id: userId,
  name: "Ada Lovelace",
  updatedAt: timestamp,
}

const organization = {
  createdAt: timestamp,
  id: organizationId,
  name: "Analytical Engines",
  slug: "analytical-engines",
  updatedAt: timestamp,
}

const membership = {
  createdAt: timestamp,
  id: membershipId,
  organizationId,
  role: "member" as const,
  updatedAt: timestamp,
  userId,
}

function createFakeIdentityService(
  overrides: Partial<IdentityService> = {}
): IdentityService {
  return {
    createMembership: vi.fn<IdentityService["createMembership"]>(
      async (input) => ({
        ...membership,
        ...input,
      })
    ),
    createOrganization: vi.fn<IdentityService["createOrganization"]>(
      async (input) => ({
        ...organization,
        ...input,
      })
    ),
    createUser: vi.fn<IdentityService["createUser"]>(async (input) => ({
      ...user,
      ...input,
      name: input.name ?? null,
    })),
    deleteMembership: vi.fn<IdentityService["deleteMembership"]>(
      async () => undefined
    ),
    deleteOrganization: vi.fn<IdentityService["deleteOrganization"]>(
      async () => undefined
    ),
    deleteUser: vi.fn<IdentityService["deleteUser"]>(async () => undefined),
    getMembership: vi.fn<IdentityService["getMembership"]>(
      async () => membership
    ),
    getOrganization: vi.fn<IdentityService["getOrganization"]>(
      async () => organization
    ),
    getUser: vi.fn<IdentityService["getUser"]>(async () => user),
    listMemberships: vi.fn<IdentityService["listMemberships"]>(async () => [
      membership,
    ]),
    listOrganizations: vi.fn<IdentityService["listOrganizations"]>(async () => [
      organization,
    ]),
    listUsers: vi.fn<IdentityService["listUsers"]>(async () => [user]),
    updateMembership: vi.fn<IdentityService["updateMembership"]>(
      async (_id, input) => ({
        ...membership,
        ...input,
      })
    ),
    updateOrganization: vi.fn<IdentityService["updateOrganization"]>(
      async (_id, input) => ({
        ...organization,
        ...input,
      })
    ),
    updateUser: vi.fn<IdentityService["updateUser"]>(async (_id, input) => ({
      ...user,
      ...input,
    })),
    ...overrides,
  }
}

describe("identity routes", () => {
  it("supports user CRUD routes", async () => {
    const identityService = createFakeIdentityService()
    const app = createApiApp({ identityService })

    await expect(
      (await app.request("/identity/users")).json()
    ).resolves.toEqual({
      users: [user],
    })

    await expect(
      (await app.request(`/identity/users/${userId}`)).json()
    ).resolves.toEqual({
      user,
    })

    const createResponse = await app.request("/identity/users", {
      body: JSON.stringify({
        email: "grace@example.com",
        name: "Grace Hopper",
      }),
      headers: {
        "content-type": "application/json",
      },
      method: "POST",
    })

    expect(createResponse.status).toBe(201)
    await expect(createResponse.json()).resolves.toMatchObject({
      user: {
        email: "grace@example.com",
        name: "Grace Hopper",
      },
    })

    const updateResponse = await app.request(`/identity/users/${userId}`, {
      body: JSON.stringify({
        name: null,
      }),
      headers: {
        "content-type": "application/json",
      },
      method: "PATCH",
    })

    expect(updateResponse.status).toBe(200)
    await expect(updateResponse.json()).resolves.toMatchObject({
      user: {
        name: null,
      },
    })

    const deleteResponse = await app.request(`/identity/users/${userId}`, {
      method: "DELETE",
    })

    expect(deleteResponse.status).toBe(204)
    expect(identityService.deleteUser).toHaveBeenCalledWith(userId)
  })

  it("supports organization CRUD routes", async () => {
    const identityService = createFakeIdentityService()
    const app = createApiApp({ identityService })

    await expect(
      (await app.request("/identity/organizations")).json()
    ).resolves.toEqual({
      organizations: [organization],
    })

    await expect(
      (await app.request(`/identity/organizations/${organizationId}`)).json()
    ).resolves.toEqual({
      organization,
    })

    const createResponse = await app.request("/identity/organizations", {
      body: JSON.stringify({
        name: "Difference League",
        slug: "difference-league",
      }),
      headers: {
        "content-type": "application/json",
      },
      method: "POST",
    })

    expect(createResponse.status).toBe(201)
    await expect(createResponse.json()).resolves.toMatchObject({
      organization: {
        name: "Difference League",
        slug: "difference-league",
      },
    })

    const updateResponse = await app.request(
      `/identity/organizations/${organizationId}`,
      {
        body: JSON.stringify({
          name: "Difference Society",
        }),
        headers: {
          "content-type": "application/json",
        },
        method: "PATCH",
      }
    )

    expect(updateResponse.status).toBe(200)
    await expect(updateResponse.json()).resolves.toMatchObject({
      organization: {
        name: "Difference Society",
      },
    })

    const deleteResponse = await app.request(
      `/identity/organizations/${organizationId}`,
      {
        method: "DELETE",
      }
    )

    expect(deleteResponse.status).toBe(204)
    expect(identityService.deleteOrganization).toHaveBeenCalledWith(
      organizationId
    )
  })

  it("supports membership CRUD routes", async () => {
    const identityService = createFakeIdentityService()
    const app = createApiApp({ identityService })

    await expect(
      (await app.request("/identity/memberships")).json()
    ).resolves.toEqual({
      memberships: [membership],
    })

    await expect(
      (await app.request(`/identity/memberships/${membershipId}`)).json()
    ).resolves.toEqual({
      membership,
    })

    const createResponse = await app.request("/identity/memberships", {
      body: JSON.stringify({
        organizationId,
        role: "owner",
        userId,
      }),
      headers: {
        "content-type": "application/json",
      },
      method: "POST",
    })

    expect(createResponse.status).toBe(201)
    await expect(createResponse.json()).resolves.toMatchObject({
      membership: {
        organizationId,
        role: "owner",
        userId,
      },
    })

    const updateResponse = await app.request(
      `/identity/memberships/${membershipId}`,
      {
        body: JSON.stringify({
          role: "owner",
        }),
        headers: {
          "content-type": "application/json",
        },
        method: "PATCH",
      }
    )

    expect(updateResponse.status).toBe(200)
    await expect(updateResponse.json()).resolves.toMatchObject({
      membership: {
        role: "owner",
      },
    })

    const deleteResponse = await app.request(
      `/identity/memberships/${membershipId}`,
      {
        method: "DELETE",
      }
    )

    expect(deleteResponse.status).toBe(204)
    expect(identityService.deleteMembership).toHaveBeenCalledWith(membershipId)
  })

  it("returns validation errors before calling services", async () => {
    const identityService = createFakeIdentityService()
    const app = createApiApp({ identityService })
    const response = await app.request("/identity/users", {
      body: JSON.stringify({
        email: "not-an-email",
      }),
      headers: {
        "content-type": "application/json",
      },
      method: "POST",
    })

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toMatchObject({
      error: "Validation failed",
    })
    expect(identityService.createUser).not.toHaveBeenCalled()
  })
})
