import { describe, expect, it } from "vitest"

import { classifyPostgresError, isPostgresError, POSTGRES_SQLSTATE } from "./postgres-errors.js"

describe("postgres error classification", () => {
  it.each([
    {
      cause: {
        code: POSTGRES_SQLSTATE.uniqueViolation,
        constraint: "workspace_organization_id_slug_unique",
      },
      expected: {
        code: POSTGRES_SQLSTATE.uniqueViolation,
        constraint: "workspace_organization_id_slug_unique",
        kind: "conflict",
      },
      label: "unique violations",
    },
    {
      cause: {
        code: POSTGRES_SQLSTATE.foreignKeyViolation,
      },
      expected: {
        code: POSTGRES_SQLSTATE.foreignKeyViolation,
        constraint: null,
        kind: "invalid_reference",
      },
      label: "foreign key violations",
    },
    {
      cause: {
        code: POSTGRES_SQLSTATE.checkViolation,
      },
      expected: {
        code: POSTGRES_SQLSTATE.checkViolation,
        constraint: null,
        kind: "validation",
      },
      label: "check violations",
    },
    {
      cause: {
        code: POSTGRES_SQLSTATE.deadlockDetected,
      },
      expected: {
        code: POSTGRES_SQLSTATE.deadlockDetected,
        constraint: null,
        kind: "retryable_transaction",
      },
      label: "deadlocks",
    },
    {
      cause: {
        code: POSTGRES_SQLSTATE.serializationFailure,
      },
      expected: {
        code: POSTGRES_SQLSTATE.serializationFailure,
        constraint: null,
        kind: "retryable_transaction",
      },
      label: "serialization failures",
    },
  ])("classifies $label", ({ cause, expected }) => {
    expect(classifyPostgresError(cause)).toEqual(expected)
  })

  it("finds nested Postgres causes", () => {
    const cause = {
      cause: {
        code: POSTGRES_SQLSTATE.uniqueViolation,
        constraint: "storage_object_provider_bucket_key_unique",
      },
      message: "Failed query",
    }

    expect(
      isPostgresError(
        cause,
        POSTGRES_SQLSTATE.uniqueViolation,
        "storage_object_provider_bucket_key_unique"
      )
    ).toBe(true)
  })

  it("returns unknown for non-Postgres errors", () => {
    expect(classifyPostgresError(new Error("connection refused"))).toEqual({
      code: null,
      constraint: null,
      kind: "unknown",
    })
  })
})
