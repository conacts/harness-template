import { createAuditService } from "@repo/audit"
import { AuditRepositoryError } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import { Effect } from "effect"
import { describe, expect, it } from "vitest"

import {
  createOrganizationAuditHooks,
  OrganizationAuditBoundaryError,
  organizationProfileUpdatedAuditAction,
} from "./audit.js"

describe("organization audit hooks", () => {
  it("records the acting user and updated organization", async () => {
    const repository = createMemoryAuditEventRepository()
    const audit = createAuditService({
      createId: () => "audit_organization_update",
      getRepository: () => repository,
      now: () => new Date("2030-01-01T12:00:00.000Z"),
    })
    const hook = createOrganizationAuditHooks({ audit }).afterUpdateOrganization!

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
    const hook = createOrganizationAuditHooks({ audit }).afterUpdateOrganization!

    await expect(hook(createUpdateHookInput())).rejects.toMatchObject({
      cause: auditFailure,
      code: "AUTH_ORGANIZATION_AUDIT_FAILED",
      name: "OrganizationAuditBoundaryError",
    } satisfies Partial<OrganizationAuditBoundaryError>)
  })

  it("rejects an organization that does not match the acting membership", async () => {
    const hook = createOrganizationAuditHooks().afterUpdateOrganization!

    await expect(
      hook({
        ...createUpdateHookInput(),
        organization: {
          ...createUpdateHookInput().organization!,
          id: "org_other",
        },
      })
    ).rejects.toMatchObject({
      code: "AUTH_ORGANIZATION_AUDIT_FAILED",
    })
  })
})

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
