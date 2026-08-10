import { Effect } from "effect"

import {
  ExampleCleanupInputError,
  ExampleInputError,
  ExampleMaterializerTargetError,
} from "../../../errors.js"
import {
  createExampleResourceKey,
  createResolvedExample,
  type ResolvedExample,
} from "../../../resolved-examples/index.js"
import {
  validateArtifactWorkflowMaterializerTargetEffect,
  type ArtifactWorkflowMaterializerTarget,
  type DbClientModule,
} from "../../artifact-workflow/testing/materialize.js"
import {
  referenceOrganizationExampleDate,
  referenceOrganizationExampleName,
} from "../definition.js"
import { validateReferenceOrganizationScopeIdEffect } from "../example.js"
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
  readonly resolvedExample: ResolvedExample<typeof referenceOrganizationExampleName>
  readonly workspaceId: string
}

export const materializeReferenceOrganizationExampleEffect = Effect.fn(
  "examples.local.materializeReferenceOrganization"
)(function* (input: MaterializeReferenceOrganizationExampleInput) {
  yield* validateReferenceOrganizationScopeIdEffect(input.runId)
  yield* validateArtifactWorkflowMaterializerTargetEffect(input.target)

  if (input.sourceResolvedExample.name !== referenceOrganizationExampleName) {
    return yield* Effect.fail(
      new ExampleInputError({
        field: "sourceResolvedExample.name",
        message: `Expected source resolved example "${referenceOrganizationExampleName}".`,
      })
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
  await assertReferenceDatabaseClientMatchesTarget(input.dbClient, input.target)

  const authTesting = await import("@repo/auth/testing")
  const identity = authTesting.createReferenceOrganizationIdentityForTesting({
    scopeId: input.runId,
  })

  if (input.replaceExisting === true) {
    await cleanupExistingReferenceOrganizationForReplacement({
      dbClient: input.dbClient,
      identity,
      runId: input.runId,
    })
  }

  const scenario = await authTesting.createReferenceOrganizationScenarioForTesting({
    scopeId: input.runId,
  })

  try {
    await settleReferenceOrganizationPasswordWrites([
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

export async function settleReferenceOrganizationPasswordWrites(
  passwordWrites: readonly Promise<void>[]
): Promise<void> {
  const results = await Promise.allSettled(passwordWrites)
  const failure = results.find((result) => result.status === "rejected")

  if (failure !== undefined) {
    throw failure.reason instanceof Error ? failure.reason : new Error(String(failure.reason))
  }
}

export async function assertDbClientSelectsMaterializerTarget(
  dbClient: {
    readonly pool: {
      readonly query: (queryText: string) => Promise<{
        readonly rows: ReadonlyArray<{
          readonly databaseName: string
          readonly serverAddress: string | null
          readonly serverPort: number | null
        }>
      }>
    }
  },
  target: ArtifactWorkflowMaterializerTarget
): Promise<MaterializerDatabaseSelection> {
  let selection: MaterializerDatabaseSelection | undefined

  try {
    const result = await dbClient.pool.query(
      `select current_database() as "databaseName", inet_server_addr()::text as "serverAddress", inet_server_port() as "serverPort"`
    )
    const row = result.rows[0]
    if (row !== undefined && row.serverAddress !== null && row.serverPort !== null) {
      selection = {
        databaseName: row.databaseName,
        serverAddress: row.serverAddress,
        serverPort: row.serverPort,
      }
    }
  } catch {
    throwDbClientTargetMismatch()
  }

  if (selection === undefined || selection.databaseName !== target.harnessDatabaseName) {
    throwDbClientTargetMismatch()
  }

  return selection
}

type MaterializerDatabaseSelection = {
  readonly databaseName: string
  readonly serverAddress: string
  readonly serverPort: number
}

export function assertDatabaseSelectionsMatch(
  supplied: MaterializerDatabaseSelection,
  processGlobal: MaterializerDatabaseSelection
): void {
  if (
    supplied.databaseName !== processGlobal.databaseName ||
    supplied.serverAddress !== processGlobal.serverAddress ||
    supplied.serverPort !== processGlobal.serverPort
  ) {
    throwDbClientTargetMismatch()
  }
}

async function assertReferenceDatabaseClientMatchesTarget(
  dbClient: DbClientModule,
  target: ArtifactWorkflowMaterializerTarget
): Promise<void> {
  const suppliedDatabaseSelection = await assertDbClientSelectsMaterializerTarget(dbClient, target)
  const defaultDbClient = await import("@repo/db/client")

  if (defaultDbClient.pool !== dbClient.pool) {
    const defaultDatabaseSelection = await assertDbClientSelectsMaterializerTarget(
      defaultDbClient,
      target
    )
    assertDatabaseSelectionsMatch(suppliedDatabaseSelection, defaultDatabaseSelection)
  }
}

function throwDbClientTargetMismatch(): never {
  throw new ExampleMaterializerTargetError({
    code: "EXAMPLES_MATERIALIZER_DB_CLIENT_MISMATCH",
    message: "Examples materialization database clients must select the validated database.",
  })
}

export const cleanupReferenceOrganizationExampleEffect = Effect.fn(
  "examples.local.cleanupReferenceOrganization"
)(function* (input: {
  readonly dbClient: DbClientModule
  readonly projection: ExampleMaterializationProjection
  readonly runId: string
  readonly target: ArtifactWorkflowMaterializerTarget
}) {
  yield* validateReferenceOrganizationScopeIdEffect(input.runId)
  yield* validateArtifactWorkflowMaterializerTargetEffect(input.target)
  yield* validateExampleMaterializationProjectionEffect(input.projection)
  yield* Effect.tryPromise({
    try: () => assertReferenceDatabaseClientMatchesTarget(input.dbClient, input.target),
    catch: (cause) => (cause instanceof Error ? cause : new Error(String(cause))),
  })

  const resourcesByKey = new Map(
    input.projection.resources.map((resource) => [resource.resourceKey, resource])
  )
  const orderedCleanupResources: ExampleMaterializationProjection["resources"][number][] = []
  const cleanupHintResourceKeys = new Set<string>()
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
    cleanupHintResourceKeys.add(resource.resourceKey)
  }

  if (
    input.projection.resources.some((resource) => resource.lifecycle !== "created") ||
    input.projection.cleanupHints.length !== input.projection.resources.length ||
    cleanupHintResourceKeys.size !== input.projection.resources.length
  ) {
    return yield* Effect.fail(
      new ExampleCleanupInputError({
        code: "EXAMPLES_CLEANUP_SCOPE_INVALID",
        message:
          "Reference-organization cleanup requires one delete hint for every created receipt resource.",
        resourceKey: null,
      })
    )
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

  const transactionResult = yield* Effect.tryPromise({
    try: () =>
      cleanupReferenceOrganizationTransaction({
        dbClient: input.dbClient,
        expectedMemberUserIds: [identity.owner.id, identity.admin.id, identity.member.id],
        expectedUserIds,
        memberResources,
        orderedCleanupResources,
        organizationId: identity.organization.id,
        workspaceResource: workspaceResources[0],
      }),
    catch: (cause) => (cause instanceof Error ? cause : new Error(String(cause))),
  })

  if (transactionResult.kind === "preflight-failed") {
    return createReferenceCleanupPreflightFailureSummary(orderedCleanupResources, input.runId)
  }
  const { cleanupSucceeded, existingKeys } = transactionResult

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

type ReferenceCleanupDbClient = {
  readonly pool: Pick<DbClientModule["pool"], "query">
}

type ReferenceMaterializationResource = ExampleMaterializationProjection["resources"][number]

async function cleanupExistingReferenceOrganizationForReplacement(input: {
  readonly dbClient: DbClientModule
  readonly identity: {
    readonly admin: { readonly id: string; readonly name: string }
    readonly member: { readonly id: string; readonly name: string }
    readonly organization: { readonly id: string; readonly name: string }
    readonly outsider: { readonly id: string; readonly name: string }
    readonly owner: { readonly id: string; readonly name: string }
  }
  readonly runId: string
}): Promise<void> {
  const expectedUsers = [
    input.identity.owner,
    input.identity.admin,
    input.identity.member,
    input.identity.outsider,
  ]
  const expectedMemberRoles = [
    { role: "owner", userId: input.identity.owner.id },
    { role: "admin", userId: input.identity.admin.id },
    { role: "member", userId: input.identity.member.id },
  ] as const
  const [organizations, users, members, workspaces] = await Promise.all([
    input.dbClient.pool.query<{ id: string }>(`select "id" from "organization" where "id" = $1`, [
      input.identity.organization.id,
    ]),
    input.dbClient.pool.query<{ id: string }>(
      `select "id" from "user" where "id" = any($1::text[]) order by "id"`,
      [expectedUsers.map((user) => user.id)]
    ),
    input.dbClient.pool.query<{ id: string; role: string; user_id: string }>(
      `select "id", "role", "user_id"
      from "member"
      where "organization_id" = $1
      order by "role", "user_id"`,
      [input.identity.organization.id]
    ),
    input.dbClient.pool.query<{ id: string; name: string; slug: string }>(
      `select "id", "name", "slug"
      from "workspace"
      where "organization_id" = $1
      order by "id"`,
      [input.identity.organization.id]
    ),
  ])

  if (
    organizations.rows.length === 0 &&
    users.rows.length === 0 &&
    members.rows.length === 0 &&
    workspaces.rows.length === 0
  ) {
    return
  }

  const membersByUserId = new Map(members.rows.map((member) => [member.user_id, member]))
  const workspace = workspaces.rows.at(0)
  const replacementScopeIsExact =
    organizations.rows.length === 1 &&
    users.rows.length === expectedUsers.length &&
    members.rows.length === expectedMemberRoles.length &&
    expectedMemberRoles.every(({ role, userId }) =>
      members.rows.some((member) => member.user_id === userId && member.role === role)
    ) &&
    workspaces.rows.length === 1 &&
    workspace !== undefined &&
    workspace.name === "Reference Operations" &&
    workspace.slug === `reference-operations-${input.runId}`

  if (!replacementScopeIsExact) {
    throw new ExampleCleanupInputError({
      code: "EXAMPLES_CLEANUP_SCOPE_INVALID",
      message:
        "Replacement requires the exact prior reference-organization graph with no additional resources.",
      resourceKey: `organization:${input.identity.organization.id}`,
    })
  }

  const memberResources = expectedMemberRoles.map(({ role, userId }) => {
    const member = membersByUserId.get(userId)
    if (member === undefined) {
      throw new ExampleCleanupInputError({
        code: "EXAMPLES_CLEANUP_SCOPE_INVALID",
        message: "Replacement could not identify the prior reference memberships.",
        resourceKey: `organization:${input.identity.organization.id}`,
      })
    }

    return replacementResource("@repo/auth", "member", member.id, role)
  })
  const workspaceResource = replacementResource(
    "@repo/workspaces",
    "workspace",
    workspace.id,
    workspace.name
  )
  const orderedCleanupResources = [
    workspaceResource,
    ...memberResources,
    ...expectedUsers.map((user) => replacementResource("@repo/auth", "user", user.id, user.name)),
    replacementResource(
      "@repo/auth",
      "organization",
      input.identity.organization.id,
      input.identity.organization.name
    ),
  ]
  const cleanupResult = await cleanupReferenceOrganizationTransaction({
    dbClient: input.dbClient,
    expectedMemberUserIds: expectedMemberRoles.map(({ userId }) => userId),
    expectedUserIds: expectedUsers.map((user) => user.id),
    memberResources,
    orderedCleanupResources,
    organizationId: input.identity.organization.id,
    workspaceResource,
  })

  if (cleanupResult.kind === "preflight-failed" || !cleanupResult.cleanupSucceeded) {
    throw new ExampleCleanupInputError({
      code: "EXAMPLES_CLEANUP_RESOURCE_PREFLIGHT_FAILED",
      message: "Replacement could not safely clean the prior reference-organization graph.",
      resourceKey: `organization:${input.identity.organization.id}`,
    })
  }
}

function replacementResource(
  ownerPackage: string,
  resourceType: string,
  resourceId: string,
  label: string
): ReferenceMaterializationResource {
  return {
    label,
    lifecycle: "created",
    ownerPackage,
    resourceId,
    resourceKey: createExampleResourceKey(resourceType, resourceId),
    resourceType,
  }
}

type ReferenceCleanupTransactionResult =
  | { readonly kind: "preflight-failed" }
  | {
      readonly cleanupSucceeded: boolean
      readonly existingKeys: ReadonlySet<string>
      readonly kind: "cleanup-attempted"
    }

async function cleanupReferenceOrganizationTransaction(input: {
  readonly dbClient: DbClientModule
  readonly expectedMemberUserIds: readonly string[]
  readonly expectedUserIds: readonly string[]
  readonly memberResources: readonly ExampleMaterializationProjection["resources"][number][]
  readonly orderedCleanupResources: readonly ExampleMaterializationProjection["resources"][number][]
  readonly organizationId: string
  readonly workspaceResource: ExampleMaterializationProjection["resources"][number] | undefined
}): Promise<ReferenceCleanupTransactionResult> {
  const client = await input.dbClient.pool.connect()
  let transactionOpen = false

  try {
    await client.query("begin")
    transactionOpen = true
    await client.query('lock table "organization", "user", "apikey" in share row exclusive mode')
    await client.query('select "id" from "organization" where "id" = $1 for update', [
      input.organizationId,
    ])
    await client.query(
      'select "id" from "user" where "id" = any($1::text[]) order by "id" for update',
      [input.expectedUserIds]
    )

    const dbClient: ReferenceCleanupDbClient = { pool: client }
    let ownershipPreflight: {
      readonly existingMembers: {
        readonly rows: readonly {
          readonly id: string
          readonly organization_id: string
          readonly user_id: string
        }[]
      }
      readonly existingWorkspaces: {
        readonly rows: readonly { readonly id: string; readonly organization_id: string }[]
      }
    } | null
    try {
      const existingMembers = await client.query<{
        id: string
        organization_id: string
        user_id: string
      }>(`select "id", "organization_id", "user_id" from "member" where "id" = any($1::text[])`, [
        input.memberResources.map((resource) => resource.resourceId),
      ])
      const existingWorkspaces = await client.query<{
        id: string
        organization_id: string
      }>(`select "id", "organization_id" from "workspace" where "id" = $1`, [
        input.workspaceResource?.resourceId,
      ])
      ownershipPreflight = { existingMembers, existingWorkspaces }
    } catch {
      ownershipPreflight = null
    }

    if (ownershipPreflight === null) {
      await client.query("rollback")
      transactionOpen = false
      return { kind: "preflight-failed" }
    }

    const expectedMemberUserIds = new Set(input.expectedMemberUserIds)
    const scopeIsInvalid =
      ownershipPreflight.existingMembers.rows.some(
        (member) =>
          member.organization_id !== input.organizationId ||
          !expectedMemberUserIds.has(member.user_id)
      ) ||
      ownershipPreflight.existingWorkspaces.rows.some(
        (workspace) => workspace.organization_id !== input.organizationId
      )

    if (scopeIsInvalid) {
      throw new ExampleCleanupInputError({
        code: "EXAMPLES_CLEANUP_SCOPE_INVALID",
        message: "Cleanup receipt resources are not owned by this reference-organization run.",
        resourceKey: input.workspaceResource?.resourceKey ?? null,
      })
    }

    const unexpectedOrganizationResource = await Effect.runPromise(
      findUnexpectedOrganizationResourceEffect({
        dbClient,
        memberIds: new Set(input.memberResources.map((resource) => resource.resourceId)),
        organizationId: input.organizationId,
        userIds: new Set(input.expectedUserIds),
        workspaceId: input.workspaceResource?.resourceId ?? "",
      })
    )
    if (unexpectedOrganizationResource !== null) {
      throw new ExampleCleanupInputError({
        code: "EXAMPLES_CLEANUP_SCOPE_INVALID",
        message:
          "Cleanup cannot delete a reference organization that contains resources absent from the receipt.",
        resourceKey: unexpectedOrganizationResource,
      })
    }

    const unexpectedUserResource = await Effect.runPromise(
      findUnexpectedUserResourceEffect({
        dbClient,
        memberIds: new Set(input.memberResources.map((resource) => resource.resourceId)),
        organizationId: input.organizationId,
        userIds: input.expectedUserIds,
      })
    )
    if (unexpectedUserResource !== null) {
      throw new ExampleCleanupInputError({
        code: "EXAMPLES_CLEANUP_SCOPE_INVALID",
        message:
          "Cleanup cannot delete reference users that contain resources absent from the receipt.",
        resourceKey: unexpectedUserResource,
      })
    }

    const existingKeys = new Set<string>()
    for (const resource of input.orderedCleanupResources) {
      const table = cleanupTable(resource.resourceType)
      if (table === undefined) {
        continue
      }
      const result = await client.query<{ id: string }>(
        `select "id" from "${table}" where "id" = $1`,
        [resource.resourceId]
      )
      if (result.rows.length > 0) {
        existingKeys.add(resource.resourceKey)
      }
    }

    const { cleanupTestDatabaseResources } = await import("@repo/db/testing")
    try {
      await cleanupTestDatabaseResources(client, {
        organizationIds: [input.organizationId],
        userIds: [...input.expectedUserIds],
      })
      await client.query("commit")
      transactionOpen = false
      return { cleanupSucceeded: true, existingKeys, kind: "cleanup-attempted" }
    } catch {
      await client.query("rollback")
      transactionOpen = false
      return { cleanupSucceeded: false, existingKeys, kind: "cleanup-attempted" }
    }
  } catch (cause) {
    if (transactionOpen) {
      try {
        await client.query("rollback")
      } catch {
        // Preserve the original cleanup failure.
      }
    }
    throw cause
  } finally {
    client.release()
  }
}

function createReferenceCleanupPreflightFailureSummary(
  resources: readonly ExampleMaterializationProjection["resources"][number][],
  runId: string
): ExampleCleanupSummary {
  const failed = resources.map(
    (resource): ExampleCleanupResourceResult => ({
      code: "EXAMPLES_CLEANUP_RESOURCE_PREFLIGHT_FAILED",
      message: "Failed to inspect a materialized reference-organization resource before cleanup.",
      ownerPackage: resource.ownerPackage,
      resourceId: resource.resourceId,
      resourceKey: resource.resourceKey,
      resourceType: resource.resourceType,
      status: "failed",
    })
  )

  return {
    counts: { deleted: 0, failed: failed.length, skipped: 0 },
    deleted: [],
    failed,
    runId,
    skipped: [],
  }
}

type ForeignKeyReferenceColumn = {
  readonly columnName: string
  readonly tableName: string
}

type ReferencedRecord = Readonly<Record<string, unknown>> & {
  readonly id?: unknown
}

type ReferenceAccountRecord = {
  readonly accountId: string
  readonly id: string
  readonly providerId: string
  readonly userId: string
}

const findUnexpectedOrganizationResourceEffect = Effect.fn(
  "examples.local.findUnexpectedReferenceOrganizationResource"
)(function* (input: {
  readonly dbClient: ReferenceCleanupDbClient
  readonly memberIds: ReadonlySet<string>
  readonly organizationId: string
  readonly userIds: ReadonlySet<string>
  readonly workspaceId: string
}) {
  const references = yield* loadForeignKeyReferencesEffect({
    dbClient: input.dbClient,
    parentTableName: "organization",
  })

  for (const reference of references.rows) {
    const tableName = quotePostgresIdentifier(reference.tableName)
    const columnName = quotePostgresIdentifier(reference.columnName)
    const records = yield* Effect.promise(() =>
      input.dbClient.pool.query<{ record: ReferencedRecord }>(
        `select to_jsonb(organization_owned_record) as "record"
        from ${tableName} as organization_owned_record
        where ${columnName} = $1
        order by "id"`,
        [input.organizationId]
      )
    )

    for (const { record } of records.rows) {
      if (!isExpectedReferenceOrganizationRecord(reference.tableName, record, input)) {
        const recordId = typeof record.id === "string" ? record.id : input.organizationId
        return `${reference.tableName}:${recordId}`
      }
    }
  }

  return null
})

const findUnexpectedUserResourceEffect = Effect.fn(
  "examples.local.findUnexpectedReferenceUserResource"
)(function* (input: {
  readonly dbClient: ReferenceCleanupDbClient
  readonly memberIds: ReadonlySet<string>
  readonly organizationId: string
  readonly userIds: readonly string[]
}) {
  const referenceIds = [input.organizationId, ...input.userIds]
  const apiKeys = yield* Effect.promise(() =>
    input.dbClient.pool.query<{ id: string }>(
      `select "id" from "apikey" where "reference_id" = any($1::text[]) order by "id" limit 1`,
      [referenceIds]
    )
  )
  const firstApiKey = apiKeys.rows[0]
  if (firstApiKey !== undefined) {
    return `apikey:${firstApiKey.id}`
  }

  const accounts = yield* Effect.promise(() =>
    input.dbClient.pool.query<ReferenceAccountRecord>(
      `select
        "account_id" as "accountId",
        "id",
        "provider_id" as "providerId",
        "user_id" as "userId"
      from "account"
      where "user_id" = any($1::text[])
      order by "id"`,
      [input.userIds]
    )
  )
  const credentialUserIds = new Set<string>()
  for (const account of accounts.rows) {
    if (
      account.providerId !== "credential" ||
      account.accountId !== account.userId ||
      credentialUserIds.has(account.userId)
    ) {
      return `account:${account.id}`
    }
    credentialUserIds.add(account.userId)
  }

  const references = yield* loadForeignKeyReferencesEffect({
    dbClient: input.dbClient,
    parentTableName: "user",
  })
  const expectedUserIds = new Set(input.userIds)
  for (const reference of references.rows) {
    if (reference.tableName === "account" && reference.columnName === "user_id") {
      continue
    }

    const tableName = quotePostgresIdentifier(reference.tableName)
    const columnName = quotePostgresIdentifier(reference.columnName)
    const records = yield* Effect.promise(() =>
      input.dbClient.pool.query<{ record: ReferencedRecord }>(
        `select to_jsonb(user_owned_record) as "record"
        from ${tableName} as user_owned_record
        where ${columnName} = any($1::text[])
        order by "id"`,
        [input.userIds]
      )
    )

    for (const { record } of records.rows) {
      if (
        !isExpectedReferenceUserRecord(reference.tableName, reference.columnName, record, {
          memberIds: input.memberIds,
          organizationId: input.organizationId,
          userIds: expectedUserIds,
        })
      ) {
        const recordId = typeof record.id === "string" ? record.id : reference.columnName
        return `${reference.tableName}:${recordId}`
      }
    }
  }

  return null
})

const loadForeignKeyReferencesEffect = Effect.fn("examples.local.loadForeignKeyReferences")(
  function* (input: {
    readonly dbClient: ReferenceCleanupDbClient
    readonly parentTableName: string
  }) {
    return yield* Effect.promise(() =>
      input.dbClient.pool.query<ForeignKeyReferenceColumn>(
        `select distinct
        child_table.relname as "tableName",
        child_column.attname as "columnName"
      from pg_constraint as constraint_definition
      join pg_class as parent_table
        on parent_table.oid = constraint_definition.confrelid
      join pg_namespace as parent_schema
        on parent_schema.oid = parent_table.relnamespace
      join pg_class as child_table
        on child_table.oid = constraint_definition.conrelid
      join pg_namespace as child_schema
        on child_schema.oid = child_table.relnamespace
      cross join lateral unnest(constraint_definition.conkey)
        with ordinality as child_key(attnum, position)
      cross join lateral unnest(constraint_definition.confkey)
        with ordinality as parent_key(attnum, position)
      join pg_attribute as child_column
        on child_column.attrelid = child_table.oid
        and child_column.attnum = child_key.attnum
      join pg_attribute as parent_column
        on parent_column.attrelid = parent_table.oid
        and parent_column.attnum = parent_key.attnum
      where constraint_definition.contype = 'f'
        and child_key.position = parent_key.position
        and parent_schema.nspname = current_schema()
        and child_schema.nspname = current_schema()
        and parent_table.relname = $1
        and parent_column.attname = 'id'
      order by "tableName", "columnName"`,
        [input.parentTableName]
      )
    )
  }
)

function isExpectedReferenceOrganizationRecord(
  tableName: string,
  record: ReferencedRecord,
  expected: {
    readonly memberIds: ReadonlySet<string>
    readonly organizationId: string
    readonly userIds: ReadonlySet<string>
    readonly workspaceId: string
  }
): boolean {
  if (tableName === "member") {
    return typeof record.id === "string" && expected.memberIds.has(record.id)
  }
  if (tableName === "workspace") {
    return record.id === expected.workspaceId
  }
  if (tableName === "audit_event") {
    return (
      record.action === "workspace.created" &&
      record.resource_type === "workspace" &&
      record.resource_id === expected.workspaceId
    )
  }
  if (tableName === "workspace_outbox_event") {
    return record.workspace_id === expected.workspaceId
  }
  if (tableName === "session") {
    return (
      record.active_organization_id === expected.organizationId &&
      typeof record.user_id === "string" &&
      expected.userIds.has(record.user_id) &&
      record.impersonated_by === null
    )
  }

  return false
}

function isExpectedReferenceUserRecord(
  tableName: string,
  columnName: string,
  record: ReferencedRecord,
  expected: {
    readonly memberIds: ReadonlySet<string>
    readonly organizationId: string
    readonly userIds: ReadonlySet<string>
  }
): boolean {
  if (tableName === "member" && columnName === "user_id") {
    return (
      typeof record.id === "string" &&
      expected.memberIds.has(record.id) &&
      record.organization_id === expected.organizationId &&
      typeof record.user_id === "string" &&
      expected.userIds.has(record.user_id)
    )
  }
  if (tableName === "session" && columnName === "user_id") {
    return (
      typeof record.user_id === "string" &&
      expected.userIds.has(record.user_id) &&
      (record.active_organization_id === expected.organizationId ||
        record.active_organization_id === null) &&
      record.impersonated_by === null
    )
  }

  return false
}

function quotePostgresIdentifier(identifier: string): string {
  return `"${identifier.replaceAll('"', '""')}"`
}

const inspectCleanupResourceAfterFailureEffect = Effect.fn(
  "examples.local.inspectReferenceCleanupResourceAfterFailure"
)(function* (input: {
  readonly dbClient: ReferenceCleanupDbClient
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
