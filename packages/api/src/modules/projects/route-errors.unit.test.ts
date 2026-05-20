import { Result } from "better-result"
import { describe, expect, it } from "vitest"

import { ApiError } from "../../errors.js"

import {
  ProjectNotFoundError,
  ProjectOrganizationForbiddenError,
  ProjectOrganizationRequiredError,
  ProjectUpdateEmptyError,
  type ProjectServiceError,
} from "./errors.js"
import { toProjectApiError, unwrapProjectResult } from "./route-errors.js"

describe("project route errors", () => {
  it.each([
    {
      domainError: new ProjectNotFoundError({ projectId: "project_123" }),
      expected: {
        code: "PROJECT_NOT_FOUND",
        message: "Project not found.",
        status: 404,
      },
      tag: "ProjectNotFoundError",
    },
    {
      domainError: new ProjectOrganizationForbiddenError({
        actorOrganizationId: "org_123",
        organizationId: "org_other",
      }),
      expected: {
        code: "PROJECT_ORGANIZATION_FORBIDDEN",
        message:
          "Project routes require an organization-scoped API key for the requested organization.",
        status: 403,
      },
      tag: "ProjectOrganizationForbiddenError",
    },
    {
      domainError: new ProjectOrganizationRequiredError(),
      expected: {
        code: "PROJECT_ORGANIZATION_REQUIRED",
        message: "Project routes require an organization-scoped API key.",
        status: 403,
      },
      tag: "ProjectOrganizationRequiredError",
    },
    {
      domainError: new ProjectUpdateEmptyError(),
      expected: {
        code: "PROJECT_UPDATE_EMPTY",
        message: "At least one project field must be provided.",
        status: 400,
      },
      tag: "ProjectUpdateEmptyError",
    },
  ] satisfies Array<{
    domainError: ProjectServiceError
    expected: {
      code: string
      message: string
      status: number
    }
    tag: ProjectServiceError["_tag"]
  }>)("maps $tag to an API error", ({ domainError, expected }) => {
    const apiError = toProjectApiError(domainError)

    expect(apiError).toBeInstanceOf(ApiError)
    expect(apiError.code).toBe(expected.code)
    expect(apiError.message).toBe(expected.message)
    expect(apiError.status).toBe(expected.status)
  })

  it("unwraps successful project service results", () => {
    expect(unwrapProjectResult(Result.ok({ id: "project_123" }))).toEqual({
      id: "project_123",
    })
  })

  it("throws mapped API errors for failed project service results", () => {
    expect(() =>
      unwrapProjectResult(Result.err(new ProjectNotFoundError({ projectId: "project_123" })))
    ).toThrow(ApiError)
  })
})
