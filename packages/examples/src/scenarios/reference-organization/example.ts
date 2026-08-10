import {
  createReferenceOrganizationIdentityForTesting,
  type ReferenceOrganizationIdentity,
} from "@repo/auth/testing"
import { buildWorkspaceRecord } from "@repo/workspaces/testing"
import { Effect } from "effect"

import { ExampleInputError } from "../../errors.js"
import { createResolvedExample, type ResolvedExample } from "../../resolved-examples/index.js"
import { referenceOrganizationExampleDate, referenceOrganizationExampleName } from "./definition.js"

export type CreateReferenceOrganizationExampleOptions = {
  readonly resolvedExampleId?: string
  readonly scopeId?: string
}

export type ReferenceOrganizationRoleAssignment = {
  readonly organizationId: string
  readonly role: "admin" | "member" | "owner"
  readonly userId: string
}

export type ReferenceOrganizationExample = {
  readonly identity: ReferenceOrganizationIdentity
  readonly resolvedExample: ResolvedExample<typeof referenceOrganizationExampleName>
  readonly roleAssignments: readonly ReferenceOrganizationRoleAssignment[]
  readonly workspace: ReturnType<typeof buildWorkspaceRecord>
}

export function createReferenceOrganizationExampleEffect(
  options: CreateReferenceOrganizationExampleOptions = {}
): Effect.Effect<ReferenceOrganizationExample, ExampleInputError> {
  return Effect.gen(function* () {
    const scopeId = yield* validateReferenceOrganizationScopeIdEffect(
      options.scopeId ?? "reference-example"
    )
    const identity = createReferenceOrganizationIdentityForTesting({ scopeId })
    const workspace = buildWorkspaceRecord({
      id: `workspace_reference_${scopeId}`,
      name: "Reference Operations",
      organizationId: identity.organization.id,
      slug: `reference-operations-${scopeId}`,
    })
    const actors = [identity.owner, identity.admin, identity.member, identity.outsider]
    const roleAssignments = [
      { organizationId: identity.organization.id, role: "owner", userId: identity.owner.id },
      { organizationId: identity.organization.id, role: "admin", userId: identity.admin.id },
      { organizationId: identity.organization.id, role: "member", userId: identity.member.id },
    ] as const
    const resources = [
      {
        label: identity.organization.name,
        ownerPackage: "@repo/auth",
        resourceId: identity.organization.id,
        resourceType: "organization",
      },
      ...actors.map((actor) => ({
        label: actor.name,
        ownerPackage: "@repo/auth",
        resourceId: actor.id,
        resourceType: "user",
      })),
      {
        label: workspace.name,
        ownerPackage: "@repo/workspaces",
        resourceId: workspace.id,
        resourceType: "workspace",
      },
    ]
    const resolvedExample = createResolvedExample({
      cleanupHints: resources.map((resource, index) => ({
        operation: "delete" as const,
        order: resource.resourceType === "organization" ? 1_030 : 1_000 + index,
        resourceId: resource.resourceId,
        resourceType: resource.resourceType,
      })),
      createdAt: referenceOrganizationExampleDate,
      graph: {
        agentRunIds: [],
        chatIds: [],
        documentIds: [],
        evidenceClaimIds: [],
        exportArtifactIds: [],
        organizationId: identity.organization.id,
        resources,
        storageObjectIds: [],
        userIds: actors.map((actor) => actor.id),
        workspaceId: workspace.id,
      },
      id: options.resolvedExampleId ?? `resolved_example_reference_${scopeId}`,
      metadataValues: {
        actorEmails: {
          admin: identity.admin.email,
          member: identity.member.email,
          outsider: identity.outsider.email,
          owner: identity.owner.email,
        },
        exampleVersion: 1,
        roleAssignments,
      },
      name: referenceOrganizationExampleName,
    })

    return { identity, resolvedExample, roleAssignments, workspace }
  })
}

export function validateReferenceOrganizationScopeIdEffect(
  scopeId: string
): Effect.Effect<string, ExampleInputError> {
  return isReferenceOrganizationScopeId(scopeId)
    ? Effect.succeed(scopeId)
    : Effect.fail(
        new ExampleInputError({
          field: "scopeId",
          message:
            "Reference organization scopeId must contain 1-32 lowercase letters or numbers separated by single dashes.",
        })
      )
}

function isReferenceOrganizationScopeId(scopeId: string): boolean {
  return scopeId.length <= 32 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(scopeId)
}
