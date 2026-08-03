import { Effect } from "effect"

import { ExampleCleanupInputError } from "../../../errors.js"
import { createResolvedExample, type ResolvedExample } from "../../../resolved-examples/index.js"
import {
  validateArtifactWorkflowMaterializerTargetEffect,
  type ArtifactWorkflowMaterializerTarget,
  type DbClientModule,
} from "../../artifact-workflow/testing/materialize.js"
import {
  referenceOrganizationExampleDate,
  referenceOrganizationExampleName,
} from "../definition.js"
import type { ExampleMaterializationProjection } from "../../../local/projection.js"
import { validateExampleMaterializationProjectionEffect } from "../../../local/projection.js"
import type { ExampleCleanupResourceResult, ExampleCleanupSummary } from "../../../local/cleanup.js"

export type MaterializeReferenceOrganizationExampleInput = {
  readonly dbClient: DbClientModule
  readonly password: string
  readonly replaceExisting?: boolean
  readonly runId: string
  readonly signInUrl: string
  readonly sourceResolvedExample: ResolvedExample
  readonly target: ArtifactWorkflowMaterializerTarget
}

export type MaterializedReferenceOrganization = {
  readonly actors: Readonly<Record<"admin" | "member" | "outsider" | "owner", string>>
  readonly organizationId: string
  readonly resolvedExample: ResolvedExample
  readonly workspaceId: string
}

export const materializeReferenceOrganizationExampleEffect = Effect.fn(
  "examples.local.materializeReferenceOrganization"
)(function* (input: MaterializeReferenceOrganizationExampleInput) {
  yield* validateArtifactWorkflowMaterializerTargetEffect(input.target)

  if (input.sourceResolvedExample.name !== referenceOrganizationExampleName) {
    return yield* Effect.fail(
      new Error(`Expected source resolved example "${referenceOrganizationExampleName}".`)
    )
  }

  return yield* Effect.tryPromise({
    try: () => materializeReferenceOrganization(input),
    catch: (cause) => (cause instanceof Error ? cause : new Error(String(cause))),
  })
})

async function materializeReferenceOrganization(
  input: MaterializeReferenceOrganizationExampleInput
): Promise<MaterializedReferenceOrganization> {
  const authTesting = await import("@repo/auth/testing")
  const identity = authTesting.createReferenceOrganizationIdentityForTesting({
    scopeId: input.runId,
  })

  if (input.replaceExisting === true) {
    const { cleanupTestDatabaseResources } = await import("@repo/db/testing")
    await cleanupTestDatabaseResources(input.dbClient.pool, {
      organizationIds: [identity.organization.id],
      userIds: [identity.owner.id, identity.admin.id, identity.member.id, identity.outsider.id],
    })
  }

  const scenario = await authTesting.createReferenceOrganizationScenarioForTesting({
    scopeId: input.runId,
  })

  try {
    await Promise.all([
      scenario.owner.setPassword(input.password),
      scenario.admin.setPassword(input.password),
      scenario.member.setPassword(input.password),
      scenario.outsider.setPassword(input.password),
    ])

    const { createWorkspacesService } = await import("@repo/workspaces")
    const workspace = await Effect.runPromise(
      createWorkspacesService().createWorkspaceEffect(
        {
          actorId: scenario.owner.user.id,
          actorType: "user",
          authorization: {
            actor: {
              organizationId: scenario.organization.id,
              type: "user",
              userId: scenario.owner.user.id,
            },
            permissionGrants: [{ permissions: ["create"], resource: "workspace" }],
          },
          configId: null,
          environment: "development",
          organizationId: scenario.organization.id,
        },
        {
          name: "Reference Operations",
          organizationId: scenario.organization.id,
          slug: `reference-operations-${input.runId}`,
        }
      )
    )
    const actors = {
      admin: scenario.admin.user.email,
      member: scenario.member.user.email,
      outsider: scenario.outsider.user.email,
      owner: scenario.owner.user.email,
    } as const
    const members = [
      scenario.owner.membership,
      scenario.admin.membership,
      scenario.member.membership,
    ]
    const users = [
      scenario.owner.user,
      scenario.admin.user,
      scenario.member.user,
      scenario.outsider.user,
    ]
    const resources = [
      exampleResource("@repo/workspaces", "workspace", workspace.id, workspace.name),
      ...members.map((member) => exampleResource("@repo/auth", "member", member.id, member.role)),
      ...users.map((user) => exampleResource("@repo/auth", "user", user.id, user.name)),
      exampleResource(
        "@repo/auth",
        "organization",
        scenario.organization.id,
        scenario.organization.name
      ),
    ]
    const resolvedExample = createResolvedExample({
      cleanupHints: resources.map((resource, index) => ({
        operation: "delete" as const,
        order: index,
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
        organizationId: scenario.organization.id,
        resources,
        storageObjectIds: [],
        userIds: users.map((user) => user.id),
        workspaceId: workspace.id,
      },
      id: `resolved_example_reference_materialized_${input.runId}`,
      metadataValues: {
        actorEmails: actors,
        exampleVersion: 1,
        materialized: true,
        signInUrl: input.signInUrl,
      },
      name: referenceOrganizationExampleName,
    })

    scenario.releaseForLocalMaterialization()

    return {
      actors,
      organizationId: scenario.organization.id,
      resolvedExample,
      workspaceId: workspace.id,
    }
  } catch (cause) {
    await scenario.cleanup()
    throw cause
  }
}

export const cleanupReferenceOrganizationExampleEffect = Effect.fn(
  "examples.local.cleanupReferenceOrganization"
)(function* (input: {
  readonly dbClient: DbClientModule
  readonly projection: ExampleMaterializationProjection
  readonly runId: string
  readonly target: ArtifactWorkflowMaterializerTarget
}) {
  yield* validateArtifactWorkflowMaterializerTargetEffect(input.target)
  yield* validateExampleMaterializationProjectionEffect(input.projection)

  const resourcesByKey = new Map(
    input.projection.resources.map((resource) => [resource.resourceKey, resource])
  )
  const orderedCleanupResources = []
  for (const hint of [...input.projection.cleanupHints].sort(compareCleanupHints)) {
    if (hint.operation !== "delete") {
      return yield* Effect.fail(
        new ExampleCleanupInputError({
          code: "EXAMPLES_CLEANUP_OPERATION_UNSUPPORTED",
          message: "Reference-organization cleanup currently supports delete hints only.",
          resourceKey: hint.resourceKey,
        })
      )
    }

    const resource = resourcesByKey.get(hint.resourceKey)
    if (resource === undefined) {
      return yield* Effect.fail(
        new ExampleCleanupInputError({
          code: "EXAMPLES_CLEANUP_RESOURCE_MISSING",
          message: "Cleanup resource is missing from the materialization projection.",
          resourceKey: hint.resourceKey,
        })
      )
    }

    orderedCleanupResources.push(resource)
  }

  const authTesting = yield* Effect.promise(() => import("@repo/auth/testing"))
  const identity = authTesting.createReferenceOrganizationIdentityForTesting({
    scopeId: input.runId,
  })
  const expectedUserIds = [
    identity.owner.id,
    identity.admin.id,
    identity.member.id,
    identity.outsider.id,
  ]
  const organizationResources = input.projection.resources.filter(
    (resource) => resource.resourceType === "organization"
  )
  const userResources = input.projection.resources.filter(
    (resource) => resource.resourceType === "user"
  )
  const memberResources = input.projection.resources.filter(
    (resource) => resource.resourceType === "member"
  )
  const workspaceResources = input.projection.resources.filter(
    (resource) => resource.resourceType === "workspace"
  )

  if (
    organizationResources.length !== 1 ||
    organizationResources[0]?.resourceId !== identity.organization.id ||
    userResources.length !== 4 ||
    userResources
      .map((resource) => resource.resourceId)
      .sort()
      .join(",") !== [...expectedUserIds].sort().join(",") ||
    memberResources.length !== 3 ||
    workspaceResources.length !== 1 ||
    input.projection.resources.length !== 9
  ) {
    return yield* Effect.fail(
      new ExampleCleanupInputError({
        code: "EXAMPLES_CLEANUP_SCOPE_INVALID",
        message: "Cleanup receipt does not match this reference-organization run.",
        resourceKey: organizationResources[0]?.resourceKey ?? null,
      })
    )
  }

  const existingMembers = yield* Effect.promise(() =>
    input.dbClient.pool.query<{ id: string; organization_id: string; user_id: string }>(
      `select "id", "organization_id", "user_id" from "member" where "id" = any($1::text[])`,
      [memberResources.map((resource) => resource.resourceId)]
    )
  )
  const existingWorkspaces = yield* Effect.promise(() =>
    input.dbClient.pool.query<{ id: string; organization_id: string }>(
      `select "id", "organization_id" from "workspace" where "id" = $1`,
      [workspaceResources[0]?.resourceId]
    )
  )
  const expectedMemberUserIds = new Set([identity.owner.id, identity.admin.id, identity.member.id])
  const scopeIsInvalid =
    existingMembers.rows.some(
      (member) =>
        member.organization_id !== identity.organization.id ||
        !expectedMemberUserIds.has(member.user_id)
    ) ||
    existingWorkspaces.rows.some(
      (workspace) => workspace.organization_id !== identity.organization.id
    )

  if (scopeIsInvalid) {
    return yield* Effect.fail(
      new ExampleCleanupInputError({
        code: "EXAMPLES_CLEANUP_SCOPE_INVALID",
        message: "Cleanup receipt resources are not owned by this reference-organization run.",
        resourceKey: workspaceResources[0]?.resourceKey ?? null,
      })
    )
  }

  const existingKeys = new Set<string>()
  for (const resource of orderedCleanupResources) {
    const table = cleanupTable(resource.resourceType)
    if (table === undefined) {
      continue
    }
    const result = yield* Effect.promise(() =>
      input.dbClient.pool.query<{ id: string }>(`select "id" from "${table}" where "id" = $1`, [
        resource.resourceId,
      ])
    )
    if (result.rows.length > 0) {
      existingKeys.add(resource.resourceKey)
    }
  }

  const { cleanupTestDatabaseResources } = yield* Effect.promise(() => import("@repo/db/testing"))
  const cleanupSucceeded = yield* Effect.promise(async () => {
    try {
      await cleanupTestDatabaseResources(input.dbClient.pool, {
        organizationIds: [identity.organization.id],
        userIds: expectedUserIds,
      })
      return true
    } catch {
      return false
    }
  })

  const deleted: ExampleCleanupResourceResult[] = []
  const failed: ExampleCleanupResourceResult[] = []
  const skipped: ExampleCleanupResourceResult[] = []
  for (const resource of orderedCleanupResources) {
    let status: ExampleCleanupResourceResult["status"]
    if (!existingKeys.has(resource.resourceKey)) {
      status = "skipped"
    } else if (cleanupSucceeded) {
      status = "deleted"
    } else {
      const existsAfterCleanup = yield* inspectCleanupResourceAfterFailureEffect({
        dbClient: input.dbClient,
        resource,
      })
      status = existsAfterCleanup === false ? "deleted" : "failed"
    }

    const result: ExampleCleanupResourceResult = {
      code: status === "failed" ? "EXAMPLES_CLEANUP_RESOURCE_DELETE_FAILED" : null,
      message:
        status === "failed"
          ? "Failed to delete a materialized reference-organization resource."
          : null,
      ownerPackage: resource.ownerPackage,
      resourceId: resource.resourceId,
      resourceKey: resource.resourceKey,
      resourceType: resource.resourceType,
      status,
    }
    if (result.status === "deleted") {
      deleted.push(result)
    } else if (result.status === "skipped") {
      skipped.push(result)
    } else {
      failed.push(result)
    }
  }

  return {
    counts: { deleted: deleted.length, failed: failed.length, skipped: skipped.length },
    deleted,
    failed,
    runId: input.runId,
    skipped,
  } satisfies ExampleCleanupSummary
})

const inspectCleanupResourceAfterFailureEffect = Effect.fn(
  "examples.local.inspectReferenceCleanupResourceAfterFailure"
)(function* (input: {
  readonly dbClient: DbClientModule
  readonly resource: ExampleMaterializationProjection["resources"][number]
}) {
  const table = cleanupTable(input.resource.resourceType)
  if (table === undefined) {
    return null
  }

  return yield* Effect.promise(async () => {
    try {
      const result = await input.dbClient.pool.query<{ id: string }>(
        `select "id" from "${table}" where "id" = $1`,
        [input.resource.resourceId]
      )
      return result.rows.length > 0
    } catch {
      return null
    }
  })
})

function compareCleanupHints(
  left: ExampleMaterializationProjection["cleanupHints"][number],
  right: ExampleMaterializationProjection["cleanupHints"][number]
): number {
  const orderDifference = left.order - right.order

  return orderDifference === 0 ? left.resourceKey.localeCompare(right.resourceKey) : orderDifference
}

function exampleResource(
  ownerPackage: string,
  resourceType: string,
  resourceId: string,
  label: string
) {
  return { label, ownerPackage, resourceId, resourceType }
}

function cleanupTable(resourceType: string): string | undefined {
  return {
    member: "member",
    organization: "organization",
    user: "user",
    workspace: "workspace",
  }[resourceType]
}
