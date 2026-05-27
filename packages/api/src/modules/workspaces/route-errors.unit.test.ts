import { Effect } from "effect"
import { describe, expect, it } from "vitest"

import { ApiError } from "../../errors.js"

import { AccessDeniedError, AccessInputError, AccessReaderError } from "@repo/access"
import {
  WorkspaceAuditRecordError,
  WorkspaceNotFoundError,
  WorkspaceOrganizationForbiddenError,
  WorkspaceOrganizationRequiredError,
  WorkspaceOutboxEventNotFoundError,
  WorkspaceOutboxPayloadError,
  WorkspaceOutboxRepositoryError,
  WorkspaceQueuePublishError,
  WorkspaceRepositoryError,
  WorkspaceSlugConflictError,
  WorkspaceUpdateEmptyError,
  type WorkspaceServiceError,
} from "@repo/workspaces"
import { runWorkspaceRouteEffect, toWorkspaceApiError } from "./route-errors.js"

describe("workspace route errors", () => {
  it.each([
    {
      domainError: new AccessDeniedError({
        actionId: "workspaces.create",
        actorType: "api_key",
        organizationId: "org_123",
        reasonCode: "api_key_scope_denied",
        safeSummary: "API key is missing required permission workspace:create.",
      }),
      expected: {
        code: "WORKSPACE_ACCESS_DENIED",
        message: "API key is missing required permission workspace:create.",
        status: 403,
      },
      tag: "AccessDeniedError",
    },
    {
      domainError: new AccessInputError({
        field: "authorization",
        message: "Workspace action authorization is required.",
      }),
      expected: {
        code: "WORKSPACE_ACCESS_INVALID",
        message: "Workspace action authorization is required.",
        status: 400,
      },
      tag: "AccessInputError",
    },
    {
      domainError: new AccessReaderError({
        cause: new Error("reader unavailable"),
        operation: "workspaceAccessReader",
      }),
      expected: {
        code: "WORKSPACE_ACCESS_READER_FAILED",
        message: "Access reader operation failed: workspaceAccessReader.",
        status: 500,
      },
      tag: "AccessReaderError",
    },
    {
      domainError: new WorkspaceAuditRecordError({ cause: new Error("database unavailable") }),
      expected: {
        code: "WORKSPACE_AUDIT_RECORD_FAILED",
        message: "Workspace audit event recording failed.",
        status: 500,
      },
      tag: "WorkspaceAuditRecordError",
    },
    {
      domainError: new WorkspaceOutboxEventNotFoundError({ outboxEventId: "workspace_outbox_123" }),
      expected: {
        code: "WORKSPACE_OUTBOX_EVENT_NOT_FOUND",
        message: "Workspace outbox event not found.",
        status: 500,
      },
      tag: "WorkspaceOutboxEventNotFoundError",
    },
    {
      domainError: new WorkspaceOutboxPayloadError({
        cause: new Error("invalid payload"),
        outboxEventId: "workspace_outbox_123",
      }),
      expected: {
        code: "WORKSPACE_OUTBOX_PAYLOAD_INVALID",
        message: "Workspace outbox event payload is invalid.",
        status: 500,
      },
      tag: "WorkspaceOutboxPayloadError",
    },
    {
      domainError: new WorkspaceOutboxRepositoryError({
        cause: new Error("database unavailable"),
        operation: "createWorkspaceOutboxEvent",
      }),
      expected: {
        code: "WORKSPACE_OUTBOX_REPOSITORY_FAILED",
        message: "Workspace outbox repository operation failed: createWorkspaceOutboxEvent.",
        status: 500,
      },
      tag: "WorkspaceOutboxRepositoryError",
    },
    {
      domainError: new WorkspaceQueuePublishError({ cause: new Error("queue unavailable") }),
      expected: {
        code: "WORKSPACE_QUEUE_PUBLISH_FAILED",
        message: "Workspace queue event publishing failed.",
        status: 500,
      },
      tag: "WorkspaceQueuePublishError",
    },
    {
      domainError: new WorkspaceNotFoundError({ workspaceId: "workspace_123" }),
      expected: {
        code: "WORKSPACE_NOT_FOUND",
        message: "Workspace not found.",
        status: 404,
      },
      tag: "WorkspaceNotFoundError",
    },
    {
      domainError: new WorkspaceOrganizationForbiddenError({
        actorOrganizationId: "org_123",
        organizationId: "org_other",
      }),
      expected: {
        code: "WORKSPACE_ORGANIZATION_FORBIDDEN",
        message:
          "Workspace operations require an organization-scoped actor for the requested organization.",
        status: 403,
      },
      tag: "WorkspaceOrganizationForbiddenError",
    },
    {
      domainError: new WorkspaceOrganizationRequiredError(),
      expected: {
        code: "WORKSPACE_ORGANIZATION_REQUIRED",
        message: "Workspace operations require an organization-scoped actor.",
        status: 403,
      },
      tag: "WorkspaceOrganizationRequiredError",
    },
    {
      domainError: new WorkspaceRepositoryError({
        cause: new Error("database unavailable"),
        operation: "listWorkspaces",
      }),
      expected: {
        code: "WORKSPACE_REPOSITORY_FAILED",
        message: "Workspace repository operation failed: listWorkspaces.",
        status: 500,
      },
      tag: "WorkspaceRepositoryError",
    },
    {
      domainError: new WorkspaceSlugConflictError({
        organizationId: "org_123",
        slug: "control-plane",
      }),
      expected: {
        code: "WORKSPACE_SLUG_CONFLICT",
        message: "Workspace slug already exists in this organization.",
        status: 409,
      },
      tag: "WorkspaceSlugConflictError",
    },
    {
      domainError: new WorkspaceUpdateEmptyError(),
      expected: {
        code: "WORKSPACE_UPDATE_EMPTY",
        message: "At least one workspace field must be provided.",
        status: 400,
      },
      tag: "WorkspaceUpdateEmptyError",
    },
  ] satisfies Array<{
    domainError: WorkspaceServiceError
    expected: {
      code: string
      message: string
      status: number
    }
    tag: WorkspaceServiceError["_tag"]
  }>)("maps $tag to an API error", ({ domainError, expected }) => {
    const apiError = toWorkspaceApiError(domainError)

    expect(apiError).toBeInstanceOf(ApiError)
    expect(apiError.code).toBe(expected.code)
    expect(apiError.message).toBe(expected.message)
    expect(apiError.status).toBe(expected.status)
  })

  it("rejects with mapped API errors when running workspace route effects", async () => {
    await expect(
      runWorkspaceRouteEffect(
        Effect.fail(new WorkspaceNotFoundError({ workspaceId: "workspace_123" }))
      )
    ).rejects.toMatchObject({
      code: "WORKSPACE_NOT_FOUND",
      status: 404,
    })
  })
})
