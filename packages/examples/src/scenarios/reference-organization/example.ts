import {
  createReferenceOrganizationIdentityForTesting,
  type ReferenceOrganizationIdentity,
} from "@repo/auth/testing"
import { buildWorkspaceRecord } from "@repo/workspaces/testing"
import { Effect } from "effect"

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
): Effect.Effect<ReferenceOrganizationExample> {
  return Effect.sync(() => {
    const scopeId = options.scopeId ?? "reference-example"
    const identity = createReferenceOrganizationIdentityForTesting({ scopeId })
    const workspace = buildWorkspaceRecord({
      id: `workspace_reference_${scopeId}`,
      name: "Reference Operations",
      organizationId: identity.organization.id,
      slug: `reference-operations-${scopeId}`,
    })
    const actors = [identity.owner, identity.admin, identity.member, identity.outsider]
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
      },
      name: referenceOrganizationExampleName,
    })

    return { identity, resolvedExample, workspace }
  })
}
