import { AuditRepositoryError, createAuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import { Effect } from "effect"
import { describe, expect, it } from "vitest"

import {
  createOrganizationAuditHooks,
  createOrganizationInvitationReference,
  type OrganizationAuditBoundaryError,
  organizationCreatedAuditAction,
  organizationInvitationSentAuditAction,
  organizationProfileUpdatedAuditAction,
  recordOrganizationInvitationDeliveryFailure,
} from "./audit.js"

describe("organization audit hooks", () => {
  it("records the acting user and newly created organization", async () => {
    const repository = createMemoryAuditEventRepository()
    const audit = createAuditService({
      createId: () => "audit_organization_create",
      getRepository: () => repository,
      now: () => new Date("2030-01-01T12:00:00.000Z"),
    })
    const hook = requireAfterCreateOrganizationHook(createOrganizationAuditHooks({ audit }))

    await hook(createCreateHookInput())

    await expect(
      Effect.runPromise(
        audit.listAuditEventsEffect({
          organizationId: "org_123",
        })
      )
    ).resolves.toEqual([
      expect.objectContaining({
        action: organizationCreatedAuditAction,
        actorId: "user_123",
        actorType: "user",
        organizationId: "org_123",
        outcome: "success",
        resourceId: "org_123",
        resourceType: "organization",
      }),
    ])
  })

  it("fails organization creation loudly when required audit persistence fails", async () => {
    const auditFailure = new AuditRepositoryError({
      cause: new Error("audit unavailable"),
      operation: "createAuditEvent",
    })
    const audit = createAuditService({
      getRepository: () => ({
        createAuditEventEffect: () => Effect.fail(auditFailure),
        listAuditEventsEffect: () => Effect.succeed([]),
      }),
    })
    const hook = requireAfterCreateOrganizationHook(createOrganizationAuditHooks({ audit }))

    await expect(hook(createCreateHookInput())).rejects.toMatchObject({
      cause: auditFailure,
      code: "AUTH_ORGANIZATION_AUDIT_FAILED",
      name: "OrganizationAuditBoundaryError",
    } satisfies Partial<OrganizationAuditBoundaryError>)
  })

  it("rejects a created organization that does not match its owner membership", async () => {
    const hook = requireAfterCreateOrganizationHook(createOrganizationAuditHooks())
    const input = createCreateHookInput()

    await expect(
      hook({
        ...input,
        member: {
          ...input.member,
          organizationId: "org_other",
        },
      })
    ).rejects.toMatchObject({
      code: "AUTH_ORGANIZATION_AUDIT_FAILED",
    })
  })

  it("records the acting user and updated organization", async () => {
    const repository = createMemoryAuditEventRepository()
    const audit = createAuditService({
      createId: () => "audit_organization_update",
      getRepository: () => repository,
      now: () => new Date("2030-01-01T12:00:00.000Z"),
    })
    const hook = requireAfterUpdateOrganizationHook(createOrganizationAuditHooks({ audit }))

    await hook(createUpdateHookInput())

    await expect(
      Effect.runPromise(
        audit.listAuditEventsEffect({
          organizationId: "org_123",
        })
      )
    ).resolves.toEqual([
      expect.objectContaining({
        action: organizationProfileUpdatedAuditAction,
        actorId: "user_123",
        actorType: "user",
        organizationId: "org_123",
        outcome: "success",
        resourceId: "org_123",
        resourceType: "organization",
      }),
    ])
  })

  it("fails loudly when required audit persistence fails", async () => {
    const auditFailure = new AuditRepositoryError({
      cause: new Error("audit unavailable"),
      operation: "createAuditEvent",
    })
    const audit = createAuditService({
      getRepository: () => ({
        createAuditEventEffect: () => Effect.fail(auditFailure),
        listAuditEventsEffect: () => Effect.succeed([]),
      }),
    })
    const hook = requireAfterUpdateOrganizationHook(createOrganizationAuditHooks({ audit }))

    await expect(hook(createUpdateHookInput())).rejects.toMatchObject({
      cause: auditFailure,
      code: "AUTH_ORGANIZATION_AUDIT_FAILED",
      name: "OrganizationAuditBoundaryError",
    } satisfies Partial<OrganizationAuditBoundaryError>)
  })

  it("rejects an organization that does not match the acting membership", async () => {
    const hook = requireAfterUpdateOrganizationHook(createOrganizationAuditHooks())
    const input = createUpdateHookInput()

    await expect(
      hook({
        ...input,
        organization: {
          ...input.organization,
          id: "org_other",
        },
      })
    ).rejects.toMatchObject({
      code: "AUTH_ORGANIZATION_AUDIT_FAILED",
    })
  })

  it("uses a deterministic one-way invitation management reference", () => {
    const invitationId = "invitation_secret_123"
    const reference = createOrganizationInvitationReference(invitationId)

    expect(reference).toMatch(/^[a-f0-9]{64}$/)
    expect(reference).toBe(createOrganizationInvitationReference(invitationId))
    expect(reference).not.toContain(invitationId)
    expect(reference).not.toBe(createOrganizationInvitationReference("invitation_other"))
  })

  it("records failed invitation delivery without recipient or invitation secrets", async () => {
    const repository = createMemoryAuditEventRepository()
    const audit = createAuditService({
      createId: () => "audit_invitation_delivery_failure",
      getRepository: () => repository,
      now: () => new Date("2030-01-01T12:00:00.000Z"),
    })

    await recordOrganizationInvitationDeliveryFailure(
      {
        actorId: "user_admin",
        invitationId: "invitation_secret_123",
        organizationId: "org_123",
      },
      { audit }
    )

    const events = await Effect.runPromise(
      audit.listAuditEventsEffect({ organizationId: "org_123" })
    )
    expect(events).toEqual([
      expect.objectContaining({
        action: organizationInvitationSentAuditAction,
        actorId: "user_admin",
        metadataJson: null,
        outcome: "failure",
        resourceId: createOrganizationInvitationReference("invitation_secret_123"),
        resourceType: "organization-invitation",
      }),
    ])
    expect(JSON.stringify(events)).not.toContain("invitation_secret_123")
    expect(JSON.stringify(events)).not.toContain("example.test")
  })
})

function requireAfterCreateOrganizationHook(
  hooks: ReturnType<typeof createOrganizationAuditHooks>
): NonNullable<ReturnType<typeof createOrganizationAuditHooks>["afterCreateOrganization"]> {
  const hook = hooks.afterCreateOrganization

  if (!hook) {
    throw new Error("Expected organization audit hooks to include afterCreateOrganization.")
  }

  return hook
}

function requireAfterUpdateOrganizationHook(
  hooks: ReturnType<typeof createOrganizationAuditHooks>
): NonNullable<ReturnType<typeof createOrganizationAuditHooks>["afterUpdateOrganization"]> {
  const hook = hooks.afterUpdateOrganization

  if (!hook) {
    throw new Error("Expected organization audit hooks to include afterUpdateOrganization.")
  }

  return hook
}

function createCreateHookInput() {
  const input = createUpdateHookInput()

  return {
    member: input.member,
    organization: input.organization,
    user: input.user,
  }
}

function createUpdateHookInput() {
  const now = new Date("2030-01-01T12:00:00.000Z")

  return {
    member: {
      createdAt: now,
      id: "member_123",
      organizationId: "org_123",
      role: "admin",
      userId: "user_123",
    },
    organization: {
      createdAt: now,
      id: "org_123",
      name: "Updated Organization",
      slug: "updated-organization",
    },
    user: {
      createdAt: now,
      email: "member@example.test",
      emailVerified: true,
      id: "user_123",
      name: "Member",
      updatedAt: now,
    },
  }
}
