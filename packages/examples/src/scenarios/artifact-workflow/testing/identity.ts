import { Effect } from "effect"

import { member, organization, user } from "@repo/db/schema"
import {
  buildMember,
  buildOrganization,
  buildUser,
  cleanupTestDatabaseResources,
  type MemberInsert,
  type OrganizationInsert,
  type UserInsert,
} from "@repo/db/testing"
import {
  createWorkspacesService,
  type WorkspaceAccessAuthorizationInput,
  type WorkspaceActorContext,
  type WorkspaceRecord,
} from "@repo/workspaces"

import type {
  ArtifactWorkflowActor,
  ArtifactWorkflowAuditContext,
  DbClientModule,
  MaterializeArtifactWorkflowExampleInput,
} from "./types.js"

export type MaterializedArtifactWorkflowIdentity = {
  readonly actor: ArtifactWorkflowActor
  readonly auditContext: ArtifactWorkflowAuditContext
  readonly memberRecord: MemberInsert
  readonly organizationRecord: OrganizationInsert
  readonly userRecord: UserInsert
  readonly workspace: WorkspaceRecord
}

export const materializeArtifactWorkflowIdentityEffect = Effect.fn(
  "examples.testing.materializeArtifactWorkflowIdentity"
)(function* (input: MaterializeArtifactWorkflowExampleInput) {
  const organizationRecord = buildOrganization({
    id: `org_examples_int_${input.runId}`,
    name: "Acme Security Review",
    slug: `examples-int-${input.runId}`,
  })
  const userRecord = buildUser({
    email: `examples-int-${input.runId}@example.test`,
    id: `user_examples_int_${input.runId}`,
    name: "Acme Admin",
  })
  const memberRecord = buildMember({
    id: `member_examples_int_${input.runId}`,
    organizationId: organizationRecord.id,
    role: "admin",
    userId: userRecord.id,
  })

  yield* Effect.promise(() =>
    seedAuthRecords({
      dbClient: input.dbClient,
      memberRecord,
      onCreatedOrganizationId: input.onCreatedOrganizationId,
      onCreatedUserId: input.onCreatedUserId,
      organizationRecord,
      userRecord,
    })
  )

  const actor = {
    id: userRecord.id,
    type: "user",
  } satisfies ArtifactWorkflowActor
  const auditContext = {
    correlationId: `corr_examples_int_${input.runId}`,
    requestId: `req_examples_int_${input.runId}`,
  } satisfies ArtifactWorkflowAuditContext
  const workspaceActor = {
    actorId: userRecord.id,
    actorType: "user",
    authorization: createWorkspaceAuthorization({
      organizationId: organizationRecord.id,
      userId: userRecord.id,
      permissions: ["create"],
    }),
    configId: null,
    environment: "test",
    organizationId: organizationRecord.id,
  } satisfies WorkspaceActorContext
  const workspace = yield* createWorkspacesService().createWorkspaceEffect(workspaceActor, {
    name: "Security Questionnaire",
    organizationId: organizationRecord.id,
    slug: `security-questionnaire-${input.runId}`,
  })

  return {
    actor,
    auditContext,
    memberRecord,
    organizationRecord,
    userRecord,
    workspace,
  } satisfies MaterializedArtifactWorkflowIdentity
})

function createWorkspaceAuthorization(input: {
  readonly organizationId: string
  readonly permissions: readonly string[]
  readonly userId: string
}): WorkspaceAccessAuthorizationInput {
  return {
    actor: {
      organizationId: input.organizationId,
      type: "user",
      userId: input.userId,
    },
    permissionGrants: [{ permissions: input.permissions, resource: "workspace" }],
  }
}

async function seedAuthRecords(input: {
  readonly dbClient: DbClientModule
  readonly memberRecord: MemberInsert
  readonly onCreatedOrganizationId?: (organizationId: string) => void
  readonly onCreatedUserId?: (userId: string) => void
  readonly organizationRecord: OrganizationInsert
  readonly userRecord: UserInsert
}): Promise<void> {
  await cleanupTestDatabaseResources(input.dbClient.pool, {
    organizationIds: [input.organizationRecord.id],
    userIds: [input.userRecord.id],
  })

  input.onCreatedOrganizationId?.(input.organizationRecord.id)
  input.onCreatedUserId?.(input.userRecord.id)

  await input.dbClient.db.insert(organization).values(input.organizationRecord)
  await input.dbClient.db.insert(user).values(input.userRecord)
  await input.dbClient.db.insert(member).values(input.memberRecord)
}
