import { and, count, desc, eq, isNull, lt, or, sql } from "drizzle-orm"
import { Effect } from "effect"

import {
  agentApprovalRequest,
  agentArtifact,
  agentPermissionSnapshot,
  agentProfile,
  agentRun,
  agentRunStep,
  agentToolInvocation,
  chat,
  chatMessage,
  chatStream,
} from "@repo/db/schema"

import { AgentsRepositoryError } from "../errors.js"
import type {
  AgentsDatabase,
  AgentsRepository,
  CreateAgentApprovalRequestRecordInput,
  CreateAgentArtifactRecordInput,
  CreateAgentPermissionSnapshotRecordInput,
  CreateAgentProfileRecordInput,
  CreateAgentRunRecordInput,
  CreateAgentRunStepRecordInput,
  CreateAgentToolInvocationRecordInput,
  ListAgentRunsRecordInput,
  ListAgentRunsPageRecordInput,
  UpdateAgentApprovalRequestStatusRecordInput,
  UpdateAgentRunStatusRecordInput,
  UpdateAgentToolInvocationStatusRecordInput,
} from "./types.js"

export function createDrizzleAgentsRepository(database: AgentsDatabase): AgentsRepository {
  const createAgentProfileEffect = insertSingleEffect(
    "createAgentProfile",
    (input: CreateAgentProfileRecordInput) =>
      database
        .insert(agentProfile)
        .values({
          defaultModelProfile: input.defaultModelProfile,
          description: input.description ?? null,
          id: input.id,
          instructionsVersion: input.instructionsVersion ?? null,
          metadataJson: input.metadataJson ?? null,
          name: input.name,
          organizationId: input.organizationId ?? null,
          slug: input.slug,
        })
        .returning()
  )
  const createAgentRunEffect = insertSingleEffect(
    "createAgentRun",
    (input: CreateAgentRunRecordInput) =>
      database
        .insert(agentRun)
        .values({
          agentProfileId: input.agentProfileId ?? null,
          allowedToolIdsJson: input.allowedToolIdsJson,
          budgetJson: input.budgetJson ?? null,
          chatId: input.chatId ?? null,
          chatStreamId: input.chatStreamId ?? null,
          correlationId: input.correlationId ?? null,
          id: input.id,
          idempotencyKey: input.idempotencyKey ?? null,
          initiatingActorId: input.initiatingActorId ?? null,
          initiatingActorType: input.initiatingActorType,
          modelProfile: input.modelProfile,
          objective: input.objective,
          organizationId: input.organizationId,
          origin: input.origin,
          policyJson: input.policyJson ?? null,
          requestId: input.requestId ?? null,
          startedAt: input.startedAt,
          status: "running",
          triggerMessageId: input.triggerMessageId ?? null,
          workflowRunId: input.workflowRunId ?? null,
          workspaceId: input.workspaceId ?? null,
        })
        .returning()
  )
  const createAgentPermissionSnapshotEffect = insertSingleEffect(
    "createAgentPermissionSnapshot",
    (input: CreateAgentPermissionSnapshotRecordInput) =>
      database
        .insert(agentPermissionSnapshot)
        .values({
          actorId: input.actorId ?? null,
          actorType: input.actorType,
          agentRunId: input.agentRunId,
          allowedToolIdsJson: input.allowedToolIdsJson,
          approvalPolicyJson: input.approvalPolicyJson ?? null,
          budgetJson: input.budgetJson ?? null,
          id: input.id,
          organizationId: input.organizationId,
          permissionsJson: input.permissionsJson,
          workspaceId: input.workspaceId ?? null,
        })
        .returning()
  )
  const createAgentRunStepEffect = insertSingleEffect(
    "createAgentRunStep",
    (input: CreateAgentRunStepRecordInput) =>
      database
        .insert(agentRunStep)
        .values({
          agentRunId: input.agentRunId,
          aiGenerationId: input.aiGenerationId ?? null,
          approvalRequestId: input.approvalRequestId ?? null,
          completedAt: input.completedAt ?? null,
          errorCode: input.errorCode ?? null,
          errorMessage: input.errorMessage ?? null,
          failedAt: input.failedAt ?? null,
          id: input.id,
          kind: input.kind,
          metadataJson: input.metadataJson ?? null,
          organizationId: input.organizationId,
          sequence: input.sequence,
          startedAt: input.startedAt ?? null,
          status: input.status,
          summary: input.summary ?? null,
          title: input.title,
          toolInvocationId: input.toolInvocationId ?? null,
          workspaceId: input.workspaceId ?? null,
        })
        .returning()
  )
  const createAgentToolInvocationEffect = insertSingleEffect(
    "createAgentToolInvocation",
    (input: CreateAgentToolInvocationRecordInput) =>
      database
        .insert(agentToolInvocation)
        .values({
          agentRunId: input.agentRunId,
          aiGenerationId: input.aiGenerationId ?? null,
          approvalRequired: input.approvalRequired,
          canceledAt: input.canceledAt ?? null,
          completedAt: input.completedAt ?? null,
          deniedAt: input.deniedAt ?? null,
          errorCode: input.errorCode ?? null,
          errorMessage: input.errorMessage ?? null,
          failedAt: input.failedAt ?? null,
          id: input.id,
          inputHash: input.inputHash ?? null,
          organizationId: input.organizationId,
          outputHash: input.outputHash ?? null,
          redactedInputJson: input.redactedInputJson ?? null,
          redactedOutputJson: input.redactedOutputJson ?? null,
          startedAt: input.startedAt ?? null,
          status: input.status,
          toolCallId: input.toolCallId ?? null,
          toolId: input.toolId,
          toolName: input.toolName,
          workspaceId: input.workspaceId ?? null,
        })
        .returning()
  )
  const createAgentApprovalRequestEffect = insertSingleEffect(
    "createAgentApprovalRequest",
    (input: CreateAgentApprovalRequestRecordInput) =>
      database
        .insert(agentApprovalRequest)
        .values({
          agentRunId: input.agentRunId,
          createdAt: input.createdAt,
          expiresAt: input.expiresAt ?? null,
          id: input.id,
          metadataJson: input.metadataJson ?? null,
          organizationId: input.organizationId,
          reason: input.reason,
          requestedByActorId: input.requestedByActorId ?? null,
          requestedByActorType: input.requestedByActorType,
          toolInvocationId: input.toolInvocationId ?? null,
          workspaceId: input.workspaceId ?? null,
        })
        .returning()
  )
  const createAgentArtifactEffect = insertSingleEffect(
    "createAgentArtifact",
    (input: CreateAgentArtifactRecordInput) =>
      database
        .insert(agentArtifact)
        .values({
          agentRunId: input.agentRunId,
          artifactType: input.artifactType,
          chatMessageId: input.chatMessageId ?? null,
          documentId: input.documentId ?? null,
          id: input.id,
          label: input.label ?? null,
          metadataJson: input.metadataJson ?? null,
          organizationId: input.organizationId,
          resourceId: input.resourceId,
          resourceType: input.resourceType,
          storageObjectId: input.storageObjectId ?? null,
          workspaceId: input.workspaceId ?? null,
        })
        .returning()
  )
  const findAgentProfileByIdEffect = Effect.fn("agents.repository.findProfile")(function* (input: {
    readonly agentProfileId: string
    readonly organizationId: string
  }) {
    const rows = yield* queryEffect("findAgentProfileById", () =>
      database
        .select()
        .from(agentProfile)
        .where(
          and(
            eq(agentProfile.id, input.agentProfileId),
            eq(agentProfile.organizationId, input.organizationId)
          )
        )
        .limit(1)
    )

    return rows[0] ?? null
  })
  const findAgentArtifactByIdEffect = Effect.fn("agents.repository.findArtifact")(
    function* (input: { readonly agentArtifactId: string; readonly organizationId: string }) {
      const rows = yield* queryEffect("findAgentArtifactById", () =>
        database
          .select()
          .from(agentArtifact)
          .where(
            and(
              eq(agentArtifact.id, input.agentArtifactId),
              eq(agentArtifact.organizationId, input.organizationId)
            )
          )
          .limit(1)
      )

      return rows[0] ?? null
    }
  )
  const findAgentRunByIdEffect = Effect.fn("agents.repository.findRun")(function* (input: {
    readonly agentRunId: string
    readonly organizationId: string
  }) {
    const rows = yield* queryEffect("findAgentRunById", () =>
      database
        .select()
        .from(agentRun)
        .where(
          and(eq(agentRun.id, input.agentRunId), eq(agentRun.organizationId, input.organizationId))
        )
        .limit(1)
    )

    return rows[0] ?? null
  })
  const findAgentPermissionSnapshotByRunIdEffect = Effect.fn(
    "agents.repository.findPermissionSnapshot"
  )(function* (input: { readonly agentRunId: string; readonly organizationId: string }) {
    const rows = yield* queryEffect("findAgentPermissionSnapshotByRunId", () =>
      database
        .select()
        .from(agentPermissionSnapshot)
        .where(
          and(
            eq(agentPermissionSnapshot.agentRunId, input.agentRunId),
            eq(agentPermissionSnapshot.organizationId, input.organizationId)
          )
        )
        .orderBy(desc(agentPermissionSnapshot.createdAt))
        .limit(1)
    )

    return rows[0] ?? null
  })
  const listAgentRunsPageEffect = Effect.fn("agents.repository.listRunPage")(function* (
    input: ListAgentRunsPageRecordInput
  ) {
    const filteredConditions = createAgentRunListConditions(input)
    const pageConditions = [...filteredConditions]

    if (input.cursor) {
      const cursorCreatedAt = sql`${input.cursor.createdAt}::timestamptz`
      const cursorCondition = or(
        lt(agentRun.createdAt, cursorCreatedAt),
        and(eq(agentRun.createdAt, cursorCreatedAt), lt(agentRun.id, input.cursor.id))
      )

      if (cursorCondition) {
        pageConditions.push(cursorCondition)
      }
    }

    const rows = yield* queryEffect("listAgentRuns", () =>
      database
        .select({
          cursorCreatedAt:
            sql<string>`to_char(${agentRun.createdAt} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`.as(
              "cursor_created_at"
            ),
          run: agentRun,
        })
        .from(agentRun)
        .where(and(...pageConditions))
        .orderBy(desc(agentRun.createdAt), desc(agentRun.id))
        .limit(input.limit + 1)
    )
    const countRows = yield* queryEffect("countAgentRuns", () =>
      database
        .select({
          value: count(),
        })
        .from(agentRun)
        .where(and(...filteredConditions))
    )
    const runs = rows.slice(0, input.limit).map(({ run }) => run)
    const lastRow = rows.length > input.limit ? rows.at(input.limit - 1) : undefined

    return {
      nextAnchor: lastRow
        ? {
            createdAt: lastRow.cursorCreatedAt,
            id: lastRow.run.id,
          }
        : null,
      runs,
      total: countRows[0]?.value ?? 0,
    }
  })
  const updateAgentRunStatusEffect = Effect.fn("agents.repository.updateRunStatus")(function* (
    input: UpdateAgentRunStatusRecordInput
  ) {
    const rows = yield* queryEffect("updateAgentRunStatus", () =>
      database
        .update(agentRun)
        .set(input.values)
        .where(
          and(eq(agentRun.id, input.agentRunId), eq(agentRun.organizationId, input.organizationId))
        )
        .returning()
    )

    return rows[0] ?? null
  })
  const findAgentToolInvocationByIdEffect = Effect.fn("agents.repository.findToolInvocation")(
    function* (input: { readonly organizationId: string; readonly toolInvocationId: string }) {
      const rows = yield* queryEffect("findAgentToolInvocationById", () =>
        database
          .select()
          .from(agentToolInvocation)
          .where(
            and(
              eq(agentToolInvocation.id, input.toolInvocationId),
              eq(agentToolInvocation.organizationId, input.organizationId)
            )
          )
          .limit(1)
      )

      return rows[0] ?? null
    }
  )
  const findAgentToolInvocationByToolCallIdEffect = Effect.fn(
    "agents.repository.findToolInvocationByToolCallId"
  )(function* (input: {
    readonly agentRunId: string
    readonly organizationId: string
    readonly toolCallId: string
  }) {
    const rows = yield* queryEffect("findAgentToolInvocationByToolCallId", () =>
      database
        .select()
        .from(agentToolInvocation)
        .where(
          and(
            eq(agentToolInvocation.agentRunId, input.agentRunId),
            eq(agentToolInvocation.organizationId, input.organizationId),
            eq(agentToolInvocation.toolCallId, input.toolCallId)
          )
        )
        .limit(1)
    )

    return rows[0] ?? null
  })
  const findMaxAgentRunStepSequenceEffect = Effect.fn("agents.repository.findMaxRunStepSequence")(
    function* (input: { readonly agentRunId: string; readonly organizationId: string }) {
      const rows = yield* queryEffect("findMaxAgentRunStepSequence", () =>
        database
          .select({
            maxSequence: sql<number | null>`max(${agentRunStep.sequence})`,
          })
          .from(agentRunStep)
          .where(
            and(
              eq(agentRunStep.agentRunId, input.agentRunId),
              eq(agentRunStep.organizationId, input.organizationId)
            )
          )
          .limit(1)
      )

      return rows[0]?.maxSequence ?? null
    }
  )
  const updateAgentToolInvocationStatusEffect = Effect.fn(
    "agents.repository.updateToolInvocationStatus"
  )(function* (input: UpdateAgentToolInvocationStatusRecordInput) {
    const rows = yield* queryEffect("updateAgentToolInvocationStatus", () =>
      database
        .update(agentToolInvocation)
        .set(input.values)
        .where(
          and(
            eq(agentToolInvocation.id, input.toolInvocationId),
            eq(agentToolInvocation.organizationId, input.organizationId),
            input.expectedStatus === undefined
              ? undefined
              : eq(agentToolInvocation.status, input.expectedStatus)
          )
        )
        .returning()
    )

    return rows[0] ?? null
  })
  const findAgentApprovalRequestByIdEffect = Effect.fn("agents.repository.findApproval")(
    function* (input: { readonly approvalRequestId: string; readonly organizationId: string }) {
      const rows = yield* queryEffect("findAgentApprovalRequestById", () =>
        database
          .select()
          .from(agentApprovalRequest)
          .where(
            and(
              eq(agentApprovalRequest.id, input.approvalRequestId),
              eq(agentApprovalRequest.organizationId, input.organizationId)
            )
          )
          .limit(1)
      )

      return rows[0] ?? null
    }
  )
  const findLatestAgentApprovalRequestByToolInvocationIdEffect = Effect.fn(
    "agents.repository.findLatestApprovalByToolInvocation"
  )(function* (input: { readonly organizationId: string; readonly toolInvocationId: string }) {
    const rows = yield* queryEffect("findLatestAgentApprovalRequestByToolInvocationId", () =>
      database
        .select()
        .from(agentApprovalRequest)
        .where(
          and(
            eq(agentApprovalRequest.organizationId, input.organizationId),
            eq(agentApprovalRequest.toolInvocationId, input.toolInvocationId)
          )
        )
        .orderBy(desc(agentApprovalRequest.createdAt), desc(agentApprovalRequest.id))
        .limit(1)
    )

    return rows[0] ?? null
  })
  const hasPendingAgentApprovalRequestsByRunIdEffect = Effect.fn(
    "agents.repository.hasPendingApprovalsByRun"
  )(function* (input: { readonly agentRunId: string; readonly organizationId: string }) {
    const rows = yield* queryEffect("hasPendingAgentApprovalRequestsByRunId", () =>
      database
        .select({ id: agentApprovalRequest.id })
        .from(agentApprovalRequest)
        .where(
          and(
            eq(agentApprovalRequest.agentRunId, input.agentRunId),
            eq(agentApprovalRequest.organizationId, input.organizationId),
            eq(agentApprovalRequest.status, "pending")
          )
        )
        .limit(1)
    )

    return rows.length > 0
  })
  const updateAgentApprovalRequestStatusEffect = Effect.fn(
    "agents.repository.updateApprovalStatus"
  )(function* (input: UpdateAgentApprovalRequestStatusRecordInput) {
    const rows = yield* queryEffect("updateAgentApprovalRequestStatus", () =>
      database
        .update(agentApprovalRequest)
        .set(input.values)
        .where(
          and(
            eq(agentApprovalRequest.id, input.approvalRequestId),
            eq(agentApprovalRequest.organizationId, input.organizationId)
          )
        )
        .returning()
    )

    return rows[0] ?? null
  })
  const findChatByIdEffect = Effect.fn("agents.repository.findChat")(function* (input: {
    readonly chatId: string
  }) {
    const rows = yield* queryEffect("findChatById", () =>
      database
        .select({
          id: chat.id,
          organizationId: chat.organizationId,
          workspaceId: chat.workspaceId,
        })
        .from(chat)
        .where(eq(chat.id, input.chatId))
        .limit(1)
    )

    return rows[0] ?? null
  })
  const findChatMessageByIdEffect = Effect.fn("agents.repository.findMessage")(function* (input: {
    readonly chatMessageId: string
  }) {
    const rows = yield* queryEffect("findChatMessageById", () =>
      database
        .select({
          chatId: chatMessage.chatId,
          id: chatMessage.id,
          organizationId: chatMessage.organizationId,
          workspaceId: chatMessage.workspaceId,
        })
        .from(chatMessage)
        .where(eq(chatMessage.id, input.chatMessageId))
        .limit(1)
    )

    return rows[0] ?? null
  })
  const findChatStreamByIdEffect = Effect.fn("agents.repository.findStream")(function* (input: {
    readonly chatStreamId: string
  }) {
    const rows = yield* queryEffect("findChatStreamById", () =>
      database
        .select({
          chatId: chatStream.chatId,
          id: chatStream.id,
          organizationId: chatStream.organizationId,
          workspaceId: chatStream.workspaceId,
        })
        .from(chatStream)
        .where(eq(chatStream.id, input.chatStreamId))
        .limit(1)
    )

    return rows[0] ?? null
  })

  return {
    createAgentApprovalRequestEffect,
    createAgentArtifactEffect,
    createAgentPermissionSnapshotEffect,
    createAgentProfileEffect,
    createAgentRunEffect,
    createAgentRunStepEffect,
    createAgentToolInvocationEffect,
    findAgentApprovalRequestByIdEffect,
    findAgentArtifactByIdEffect,
    findLatestAgentApprovalRequestByToolInvocationIdEffect,
    findAgentPermissionSnapshotByRunIdEffect,
    findAgentProfileByIdEffect,
    findAgentRunByIdEffect,
    findAgentToolInvocationByIdEffect,
    findAgentToolInvocationByToolCallIdEffect,
    findMaxAgentRunStepSequenceEffect,
    findChatByIdEffect,
    findChatMessageByIdEffect,
    findChatStreamByIdEffect,
    hasPendingAgentApprovalRequestsByRunIdEffect,
    listAgentRunsPageEffect,
    updateAgentApprovalRequestStatusEffect,
    updateAgentRunStatusEffect,
    updateAgentToolInvocationStatusEffect,
  }
}

function insertSingleEffect<TInput, TRecord>(
  operation: string,
  run: (input: TInput) => Promise<TRecord[]>
): (input: TInput) => Effect.Effect<TRecord, AgentsRepositoryError> {
  return Effect.fn(`agents.repository.${operation}`)(function* (input: TInput) {
    const rows = yield* queryEffect(operation, () => run(input))
    const row = rows[0]

    if (row === undefined) {
      return yield* Effect.fail(
        new AgentsRepositoryError({
          cause: new Error(`${operation} did not return a row.`),
          operation,
        })
      )
    }

    return row
  })
}

function queryEffect<T>(
  operation: string,
  run: () => Promise<T>
): Effect.Effect<T, AgentsRepositoryError> {
  return Effect.tryPromise({
    try: run,
    catch: (cause) =>
      new AgentsRepositoryError({
        cause,
        operation,
      }),
  })
}

function createAgentRunListConditions(input: ListAgentRunsRecordInput) {
  const conditions = [eq(agentRun.organizationId, input.organizationId)]

  if (input.status) {
    conditions.push(eq(agentRun.status, input.status))
  }

  if (input.workspaceId !== undefined) {
    conditions.push(
      input.workspaceId === null
        ? isNull(agentRun.workspaceId)
        : eq(agentRun.workspaceId, input.workspaceId)
    )
  }

  return conditions
}
