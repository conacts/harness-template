import { createAuditService, type AuditService } from "@repo/audit"
import type { OrganizationOptions } from "better-auth/plugins/organization"

import { runPromiseEffectOrThrow } from "../effect.js"

export const organizationProfileUpdatedAuditAction = "organization.profile.updated"

export class OrganizationAuditBoundaryError extends Error {
  readonly code = "AUTH_ORGANIZATION_AUDIT_FAILED"

  constructor(options: { readonly cause: unknown }) {
    super("Required organization audit history could not be recorded.", {
      cause: options.cause,
    })
    this.name = "OrganizationAuditBoundaryError"
  }
}

export type CreateOrganizationAuditHooksOptions = {
  readonly audit?: AuditService
}

export function createOrganizationAuditHooks(
  options: CreateOrganizationAuditHooksOptions = {}
): NonNullable<OrganizationOptions["organizationHooks"]> {
  const audit = options.audit ?? createAuditService()

  return {
    afterUpdateOrganization: async ({ member, organization, user }) => {
      const organizationId = organization?.id ?? member.organizationId

      if (!organizationId || organizationId !== member.organizationId) {
        throw new OrganizationAuditBoundaryError({
          cause: new Error("Updated organization did not match the acting membership."),
        })
      }

      try {
        // architecture-allow required-audit-outside-transaction -- Better Auth owns the
        // preceding organization write; this hook fails loudly when its required audit write fails.
        await runPromiseEffectOrThrow(
          audit.recordAuditEventEffect({
            action: organizationProfileUpdatedAuditAction,
            actor: {
              id: user.id,
              type: "user",
            },
            organizationId,
            outcome: "success",
            resource: {
              id: organizationId,
              type: "organization",
            },
          })
        )
      } catch (cause) {
        throw new OrganizationAuditBoundaryError({ cause })
      }
    },
  }
}
