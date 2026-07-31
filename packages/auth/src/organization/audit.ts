import { createAuditService, type AuditService } from "@repo/audit"
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api"
import type { OrganizationOptions } from "better-auth/plugins/organization"
import { z } from "zod"

import { runPromiseEffectOrThrow } from "../effect.js"
import { createOrganizationInvitationReference } from "../invitation-reference.js"

export { createOrganizationInvitationReference } from "../invitation-reference.js"

export const organizationCreatedAuditAction = "organization.created"
export const organizationProfileUpdatedAuditAction = "organization.profile.updated"
export const organizationInvitationSentAuditAction = "organization.invitation.sent"
const organizationInvitationCanceledAuditAction = "organization.invitation.canceled"
const organizationInvitationAcceptedAuditAction = "organization.invitation.accepted"
const organizationMemberRoleUpdatedAuditAction = "organization.member.role.updated"
const organizationMemberRemovedAuditAction = "organization.member.removed"

const auditedOrganizationMutationPaths = {
  "/organization/accept-invitation": organizationInvitationAcceptedAuditAction,
  "/organization/cancel-invitation": organizationInvitationCanceledAuditAction,
  "/organization/invite-member": organizationInvitationSentAuditAction,
  "/organization/remove-member": organizationMemberRemovedAuditAction,
  "/organization/update-member-role": organizationMemberRoleUpdatedAuditAction,
} as const

const sessionSchema = z.object({
  session: z.object({ activeOrganizationId: z.string().nullable().optional() }),
  user: z.object({ id: z.string() }),
})
const invitationSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
})
const memberSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
})
const invitationResultSchema = z.union([
  invitationSchema,
  z.object({ invitation: invitationSchema }),
])
const memberResultSchema = z.union([memberSchema, z.object({ member: memberSchema })])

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

export type OrganizationInvitationDeliveryFailureInput = {
  readonly actorId: string
  readonly invitationId: string
  readonly organizationId: string
}

export function createOrganizationAuditHooks(
  options: CreateOrganizationAuditHooksOptions = {}
): NonNullable<OrganizationOptions["organizationHooks"]> {
  const audit = options.audit ?? createAuditService()

  return {
    afterCreateOrganization: async ({ member, organization, user }) => {
      if (
        organization.id.length === 0 ||
        member.organizationId !== organization.id ||
        member.userId !== user.id
      ) {
        throw new OrganizationAuditBoundaryError({
          cause: new Error("Created organization did not match its owner membership."),
        })
      }

      // architecture-allow required-audit-outside-transaction -- Better Auth owns the
      // preceding organization and owner-member writes; this hook fails loudly when
      // its required audit write fails.
      await recordOrganizationLifecycleAuditEvent(audit, {
        action: organizationCreatedAuditAction,
        actorId: user.id,
        organizationId: organization.id,
        outcome: "success",
        resource: {
          id: organization.id,
          type: "organization",
        },
      })
    },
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

export function createOrganizationLifecycleAuditHook(
  options: CreateOrganizationAuditHooksOptions = {}
) {
  const audit = options.audit ?? createAuditService()

  return createAuthMiddleware(async (context) => {
    if (!isAuditedOrganizationMutationPath(context.path)) {
      return
    }

    const session = sessionSchema.safeParse(await getSessionFromCtx(context)).data

    if (!session) {
      return
    }

    const returned = context.context.returned

    if (returned instanceof APIError) {
      if (returned.statusCode !== 401 && returned.statusCode !== 403) {
        return
      }

      const organizationId = session.session.activeOrganizationId

      if (organizationId === null || organizationId === undefined || organizationId.length === 0) {
        return
      }

      await recordOrganizationLifecycleAuditEvent(audit, {
        action: auditedOrganizationMutationPaths[context.path],
        actorId: session.user.id,
        organizationId,
        outcome: "denied",
        resource: {
          id: organizationId,
          type: "organization",
        },
      })
      return
    }

    const resource = readOrganizationMutationResource(context.path, returned)

    if (!resource) {
      throw new OrganizationAuditBoundaryError({
        cause: new Error(`Organization mutation ${context.path} returned an invalid resource.`),
      })
    }

    await recordOrganizationLifecycleAuditEvent(audit, {
      action: auditedOrganizationMutationPaths[context.path],
      actorId: session.user.id,
      organizationId: resource.organizationId,
      outcome: "success",
      resource: resource.resource,
    })
  })
}

export async function recordOrganizationInvitationDeliveryFailure(
  input: OrganizationInvitationDeliveryFailureInput,
  options: CreateOrganizationAuditHooksOptions = {}
): Promise<void> {
  await recordOrganizationLifecycleAuditEvent(options.audit ?? createAuditService(), {
    action: organizationInvitationSentAuditAction,
    actorId: input.actorId,
    organizationId: input.organizationId,
    outcome: "failure",
    resource: {
      id: createOrganizationInvitationReference(input.invitationId),
      type: "organization-invitation",
    },
  })
}

function isAuditedOrganizationMutationPath(
  path: string | undefined
): path is keyof typeof auditedOrganizationMutationPaths {
  return (
    path !== undefined && path.length > 0 && Object.hasOwn(auditedOrganizationMutationPaths, path)
  )
}

function readOrganizationMutationResource(
  path: keyof typeof auditedOrganizationMutationPaths,
  returned: unknown
) {
  if (path.includes("invitation") || path === "/organization/invite-member") {
    const invitation = invitationResultSchema.safeParse(returned).data

    if (!invitation) {
      return null
    }

    const record = "invitation" in invitation ? invitation.invitation : invitation

    return {
      organizationId: record.organizationId,
      resource: {
        id: createOrganizationInvitationReference(record.id),
        type: "organization-invitation",
      },
    }
  }

  const member = memberResultSchema.safeParse(returned).data

  if (!member) {
    return null
  }

  const record = "member" in member ? member.member : member

  return {
    organizationId: record.organizationId,
    resource: {
      id: record.id,
      type: "organization-member",
    },
  }
}

async function recordOrganizationLifecycleAuditEvent(
  audit: AuditService,
  input: {
    readonly action: string
    readonly actorId: string
    readonly organizationId: string
    readonly outcome: "denied" | "failure" | "success"
    readonly resource: { readonly id: string; readonly type: string }
  }
): Promise<void> {
  try {
    await runPromiseEffectOrThrow(
      audit.recordAuditEventEffect({
        action: input.action,
        actor: {
          id: input.actorId,
          type: "user",
        },
        organizationId: input.organizationId,
        outcome: input.outcome,
        resource: input.resource,
      })
    )
  } catch (cause) {
    throw new OrganizationAuditBoundaryError({ cause })
  }
}
