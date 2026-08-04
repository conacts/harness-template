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

export type ReferenceOrganizationExample = {
  readonly identity: ReferenceOrganizationIdentity
  readonly resolvedExample: ResolvedExample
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
    const memberships = [
      { actor: identity.owner, role: "owner" },
      { actor: identity.admin, role: "admin" },
      { actor: identity.member, role: "member" },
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
      ...memberships.map(({ actor, role }) => ({
        label: `${actor.name} (${role})`,
        ownerPackage: "@repo/auth",
        resourceId: `member_reference_${scopeId}_${role}`,
        resourceType: "member",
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
      },
      name: referenceOrganizationExampleName,
    })

    return { identity, resolvedExample, workspace }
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
