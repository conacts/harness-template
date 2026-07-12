import { Effect } from "effect"

import {
  cleanupTestDatabaseResources,
  type CleanupTestDatabaseResourcesInput,
} from "@repo/db/testing"

import { ExampleCleanupInputError, ExampleCleanupResourceError } from "../errors.js"
import {
  validateArtifactWorkflowMaterializerTargetEffect,
  type ArtifactWorkflowMaterializerTarget,
  type DbClientModule,
} from "../scenarios/artifact-workflow/testing/materialize.js"
import {
  validateExampleMaterializationProjectionEffect,
  type ExampleMaterializationProjection,
} from "./projection.js"

export type ExampleCleanupResourceStatus = "deleted" | "failed" | "skipped"

export type ExampleCleanupResourceResult = {
  readonly code: string | null
  readonly message: string | null
  readonly ownerPackage: string | null
  readonly resourceId: string
  readonly resourceKey: string
  readonly resourceType: string
  readonly status: ExampleCleanupResourceStatus
}

export type ExampleCleanupSummary = {
  readonly counts: {
    readonly deleted: number
    readonly failed: number
    readonly skipped: number
  }
  readonly deleted: readonly ExampleCleanupResourceResult[]
  readonly failed: readonly ExampleCleanupResourceResult[]
  readonly runId: string
  readonly skipped: readonly ExampleCleanupResourceResult[]
}

export type ArtifactWorkflowCleanupExecutor = {
  readonly cleanupResourceEffect: (input: {
    readonly organizationId: string
    readonly resource: ExampleMaterializationProjection["resources"][number]
  }) => Effect.Effect<"deleted" | "skipped", ExampleCleanupResourceError>
}

export type CleanupArtifactWorkflowProjectionInput = {
  readonly executor: ArtifactWorkflowCleanupExecutor
  readonly projection: ExampleMaterializationProjection
  readonly runId: string
  readonly target: ArtifactWorkflowMaterializerTarget
}

export type CleanupArtifactWorkflowExampleInput = Omit<
  CleanupArtifactWorkflowProjectionInput,
  "executor"
> & {
  readonly dbClient: DbClientModule
}

type CleanupResourceDefinition = {
  readonly cleanup: (dbClient: DbClientModule, resourceId: string) => Promise<void>
  readonly ownerPackage: string
  readonly resourceType: string
  readonly scope: "global" | "organization"
  readonly tableName: string
}

const cleanupRunIdPattern = /^[a-z0-9][a-z0-9-]{2,39}$/
const deletedCleanupStatus = "deleted"
const skippedCleanupStatus = "skipped"

export const cleanupArtifactWorkflowExampleEffect = Effect.fn(
  "examples.local.cleanupArtifactWorkflowExample"
)(function* (input: CleanupArtifactWorkflowExampleInput) {
  return yield* cleanupArtifactWorkflowProjectionEffect({
    executor: createArtifactWorkflowDatabaseCleanupExecutor(input.dbClient),
    projection: input.projection,
    runId: input.runId,
    target: input.target,
  })
})

export const cleanupArtifactWorkflowProjectionEffect = Effect.fn(
  "examples.local.cleanupArtifactWorkflowProjection"
)(function* (input: CleanupArtifactWorkflowProjectionInput) {
  yield* validateArtifactWorkflowMaterializerTargetEffect(input.target)
  yield* validateExampleMaterializationProjectionEffect(input.projection)
  const organizationId = yield* validateArtifactWorkflowCleanupScopeEffect({
    projection: input.projection,
    runId: input.runId,
  })

  const deleted: ExampleCleanupResourceResult[] = []
  const failed: ExampleCleanupResourceResult[] = []
  const skipped: ExampleCleanupResourceResult[] = []
  const resourcesByKey = new Map(
    input.projection.resources.map((resource) => [resource.resourceKey, resource])
  )
  const orderedCleanupHints = [...input.projection.cleanupHints].sort(compareCleanupHints)

  for (const hint of orderedCleanupHints) {
    const resource = resourcesByKey.get(hint.resourceKey)

    if (!resource) {
      return yield* Effect.fail(
        new ExampleCleanupInputError({
          code: "EXAMPLES_CLEANUP_RESOURCE_MISSING",
          message: "Cleanup resource is missing from the materialization projection.",
          resourceKey: hint.resourceKey,
        })
      )
    }

    const result = yield* input.executor
      .cleanupResourceEffect({
        organizationId,
        resource,
      })
      .pipe(
        Effect.match({
          onFailure: (error): ExampleCleanupResourceResult => ({
            code: error.code,
            message: error.message,
            ownerPackage: resource.ownerPackage,
            resourceId: resource.resourceId,
            resourceKey: resource.resourceKey,
            resourceType: resource.resourceType,
            status: "failed",
          }),
          onSuccess: (status): ExampleCleanupResourceResult => ({
            code: null,
            message: null,
            ownerPackage: resource.ownerPackage,
            resourceId: resource.resourceId,
            resourceKey: resource.resourceKey,
            resourceType: resource.resourceType,
            status,
          }),
        })
      )

    if (result.status === "deleted") {
      deleted.push(result)
    } else if (result.status === "skipped") {
      skipped.push(result)
    } else {
      failed.push(result)
    }
  }

  return {
    counts: {
      deleted: deleted.length,
      failed: failed.length,
      skipped: skipped.length,
    },
    deleted,
    failed,
    runId: input.runId,
    skipped,
  } satisfies ExampleCleanupSummary
})

function compareCleanupHints(
  left: ExampleMaterializationProjection["cleanupHints"][number],
  right: ExampleMaterializationProjection["cleanupHints"][number]
): number {
  const orderDifference = left.order - right.order

  return orderDifference === 0 ? left.resourceKey.localeCompare(right.resourceKey) : orderDifference
}

export function createArtifactWorkflowDatabaseCleanupExecutor(
  dbClient: DbClientModule
): ArtifactWorkflowCleanupExecutor {
  return {
    cleanupResourceEffect: Effect.fn("examples.local.cleanupArtifactWorkflowResource")(
      function* (input) {
        const definition = getCleanupResourceDefinition(input.resource.resourceType)

        if (!definition || definition.ownerPackage !== input.resource.ownerPackage) {
          return yield* Effect.fail(
            new ExampleCleanupResourceError({
              cause: null,
              code: "EXAMPLES_CLEANUP_RESOURCE_UNSUPPORTED",
              message: "Resource type or owner is not supported by artifact-workflow cleanup.",
              resourceKey: input.resource.resourceKey,
            })
          )
        }

        const exists = yield* resourceExistsEffect({
          dbClient,
          definition,
          organizationId: input.organizationId,
          resourceId: input.resource.resourceId,
          resourceKey: input.resource.resourceKey,
        })

        if (!exists) {
          return skippedCleanupStatus
        }

        yield* Effect.tryPromise({
          try: () => definition.cleanup(dbClient, input.resource.resourceId),
          catch: (cause) =>
            new ExampleCleanupResourceError({
              cause,
              code: "EXAMPLES_CLEANUP_RESOURCE_DELETE_FAILED",
              message: "Failed to delete a materialized example resource.",
              resourceKey: input.resource.resourceKey,
            }),
        })

        return deletedCleanupStatus
      }
    ),
  }
}

const validateArtifactWorkflowCleanupScopeEffect = Effect.fn(
  "examples.local.validateArtifactWorkflowCleanupScope"
)(function* (input: {
  readonly projection: ExampleMaterializationProjection
  readonly runId: string
}) {
  if (!cleanupRunIdPattern.test(input.runId)) {
    return yield* Effect.fail(
      new ExampleCleanupInputError({
        code: "EXAMPLES_CLEANUP_RUN_ID_INVALID",
        message: "Cleanup requires the materializer run id from the emitted receipt.",
      })
    )
  }

  const identityExpectations = [
    {
      resourceId: `org_examples_int_${input.runId}`,
      resourceType: "organization",
    },
    {
      resourceId: `user_examples_int_${input.runId}`,
      resourceType: "user",
    },
    {
      resourceId: `member_examples_int_${input.runId}`,
      resourceType: "member",
    },
  ]

  for (const expectation of identityExpectations) {
    const matchingResources = input.projection.resources.filter(
      (resource) => resource.resourceType === expectation.resourceType
    )

    if (
      matchingResources.length !== 1 ||
      matchingResources[0]?.resourceId !== expectation.resourceId
    ) {
      return yield* Effect.fail(
        new ExampleCleanupInputError({
          code: "EXAMPLES_CLEANUP_SCOPE_INVALID",
          message: `Cleanup receipt does not match the ${expectation.resourceType} created by this run.`,
          resourceKey: matchingResources[0]?.resourceKey ?? null,
        })
      )
    }
  }

  for (const hint of input.projection.cleanupHints) {
    if (hint.operation !== "delete") {
      return yield* Effect.fail(
        new ExampleCleanupInputError({
          code: "EXAMPLES_CLEANUP_OPERATION_UNSUPPORTED",
          message: "Artifact-workflow cleanup currently supports delete hints only.",
          resourceKey: hint.resourceKey,
        })
      )
    }

    const resource = input.projection.resources.find(
      (candidate) => candidate.resourceKey === hint.resourceKey
    )
    const definition = resource ? getCleanupResourceDefinition(resource.resourceType) : undefined

    if (!resource || !definition || definition.ownerPackage !== resource.ownerPackage) {
      return yield* Effect.fail(
        new ExampleCleanupInputError({
          code: "EXAMPLES_CLEANUP_RESOURCE_UNSUPPORTED",
          message: "Cleanup receipt contains an unsupported resource type or owner.",
          resourceKey: hint.resourceKey,
        })
      )
    }
  }

  return `org_examples_int_${input.runId}`
})

const resourceExistsEffect = Effect.fn("examples.local.cleanupResourceExists")(function* (input: {
  readonly dbClient: DbClientModule
  readonly definition: CleanupResourceDefinition
  readonly organizationId: string
  readonly resourceId: string
  readonly resourceKey: string
}) {
  const result = yield* Effect.tryPromise({
    try: () =>
      input.definition.scope === "organization"
        ? input.dbClient.pool.query<{ readonly id: string }>(
            `select "id" from "${input.definition.tableName}" where "id" = $1 and "organization_id" = $2`,
            [input.resourceId, input.organizationId]
          )
        : input.dbClient.pool.query<{ readonly id: string }>(
            `select "id" from "${input.definition.tableName}" where "id" = $1`,
            [input.resourceId]
          ),
    catch: (cause) =>
      new ExampleCleanupResourceError({
        cause,
        code: "EXAMPLES_CLEANUP_RESOURCE_INSPECTION_FAILED",
        message: "Failed to inspect a materialized example resource before cleanup.",
        resourceKey: input.resourceKey,
      }),
  })

  return result.rows.length > 0
})

function getCleanupResourceDefinition(resourceType: string): CleanupResourceDefinition | undefined {
  return cleanupResourceDefinitions.find((definition) => definition.resourceType === resourceType)
}

function cleanupWithInput(
  createInput: (resourceId: string) => CleanupTestDatabaseResourcesInput
): CleanupResourceDefinition["cleanup"] {
  return async (dbClient, resourceId) => {
    await cleanupTestDatabaseResources(dbClient.pool, createInput(resourceId))
  }
}

const cleanupResourceDefinitions: readonly CleanupResourceDefinition[] = [
  cleanupDefinition("agent_artifact", "@repo/agents", "agent_artifact", (id) => ({
    agentArtifactIds: [id],
  })),
  cleanupDefinition(
    "agent_permission_snapshot",
    "@repo/agents",
    "agent_permission_snapshot",
    (id) => ({ agentPermissionSnapshotIds: [id] })
  ),
  cleanupDefinition("agent_profile", "@repo/agents", "agent_profile", (id) => ({
    agentProfileIds: [id],
  })),
  cleanupDefinition("agent_run", "@repo/agents", "agent_run", (id) => ({
    agentRunIds: [id],
  })),
  cleanupDefinition("agent_run_step", "@repo/agents", "agent_run_step", (id) => ({
    agentRunStepIds: [id],
  })),
  cleanupDefinition("agent_tool_invocation", "@repo/agents", "agent_tool_invocation", (id) => ({
    agentToolInvocationIds: [id],
  })),
  cleanupDefinition("chat", "@repo/chat", "chat", (id) => ({ chatIds: [id] })),
  cleanupDefinition("chat_message", "@repo/chat", "chat_message", (id) => ({
    chatMessageIds: [id],
  })),
  cleanupDefinition("chat_participant", "@repo/chat", "chat_participant", (id) => ({
    chatParticipantIds: [id],
  })),
  cleanupDefinition("chat_stream", "@repo/chat", "chat_stream", (id) => ({
    chatStreamIds: [id],
  })),
  cleanupDefinition("document", "@repo/documents", "document", (id) => ({
    documentIds: [id],
  })),
  cleanupDefinition("document_chunk", "@repo/documents", "document_chunk", (id) => ({
    documentChunkIds: [id],
  })),
  cleanupDefinition("document_parse_run", "@repo/documents", "document_parse_run", (id) => ({
    documentParseRunIds: [id],
  })),
  cleanupDefinition("document_source_span", "@repo/documents", "document_source_span", (id) => ({
    documentSourceSpanIds: [id],
  })),
  cleanupDefinition("document_version", "@repo/documents", "document_version", (id) => ({
    documentVersionIds: [id],
  })),
  cleanupDefinition("evidence_citation", "@repo/evidence", "evidence_citation", (id) => ({
    evidenceCitationIds: [id],
  })),
  cleanupDefinition("evidence_claim", "@repo/evidence", "evidence_claim", (id) => ({
    evidenceClaimIds: [id],
  })),
  cleanupDefinition("export_artifact", "@repo/exports", "export_artifact", (id) => ({
    exportArtifactIds: [id],
  })),
  cleanupDefinition(
    "organization",
    "@repo/auth",
    "organization",
    (id) => ({
      organizationIds: [id],
    }),
    "global"
  ),
  {
    cleanup: async (dbClient, resourceId) => {
      await dbClient.pool.query('delete from "member" where "id" = $1', [resourceId])
    },
    ownerPackage: "@repo/auth",
    resourceType: "member",
    scope: "organization",
    tableName: "member",
  },
  cleanupDefinition("storage_object", "@repo/storage", "storage_object", (id) => ({
    storageObjectIds: [id],
  })),
  cleanupDefinition("user", "@repo/auth", "user", (id) => ({ userIds: [id] }), "global"),
  cleanupDefinition("workspace", "@repo/workspaces", "workspace", (id) => ({
    workspaceIds: [id],
  })),
]

function cleanupDefinition(
  resourceType: string,
  ownerPackage: string,
  tableName: string,
  createInput: (resourceId: string) => CleanupTestDatabaseResourcesInput,
  scope: CleanupResourceDefinition["scope"] = "organization"
): CleanupResourceDefinition {
  return {
    cleanup: cleanupWithInput(createInput),
    ownerPackage,
    resourceType,
    scope,
    tableName,
  }
}
