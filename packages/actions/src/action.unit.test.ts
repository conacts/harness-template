import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { defineAction } from "./action.js"

describe("defineAction", () => {
  it.effect("normalizes optional capability metadata to empty arrays", () =>
    Effect.sync(() => {
      const action = defineAction({
        id: "documents.list",
        kind: "query",
        owner: "@repo/documents",
        surfaces: ["api", "sdk"],
      })

      assert.deepStrictEqual(action, {
        auditExpectations: [],
        id: "documents.list",
        journeyRequirements: [],
        kind: "query",
        owner: "@repo/documents",
        requiredPermissions: [],
        surfaces: ["api", "sdk"],
        trustedActorTypes: [],
        visibility: "public",
      })
    })
  )

  it.effect("preserves declared permission, audit, journey, trust, and description metadata", () =>
    Effect.sync(() => {
      const action = defineAction({
        auditExpectations: [
          {
            action: "document.parse.completed",
            outcomes: ["success"],
            resourceType: "document_parse_run",
          },
        ],
        description: "Parse a text document version into chunks.",
        id: "documents.version.parse_text",
        journeyRequirements: [
          {
            journeyId: "documents.parse-text",
            mode: "api-in-process",
          },
        ],
        kind: "mutation",
        owner: "@repo/documents",
        requiredPermissions: [
          {
            permissions: ["write"],
            resource: "organization",
          },
        ],
        surfaces: [
          {
            operationId: "parseTextDocumentVersion",
            type: "api",
          },
          {
            command: "documents parse-text",
            type: "harness",
          },
          {
            type: "workflow",
            workflowId: "documents.parse-text",
          },
        ],
        trustedActorTypes: ["workflow"],
        visibility: "public",
      })

      assert.deepStrictEqual(action, {
        auditExpectations: [
          {
            action: "document.parse.completed",
            outcomes: ["success"],
            resourceType: "document_parse_run",
          },
        ],
        description: "Parse a text document version into chunks.",
        id: "documents.version.parse_text",
        journeyRequirements: [
          {
            journeyId: "documents.parse-text",
            mode: "api-in-process",
          },
        ],
        kind: "mutation",
        owner: "@repo/documents",
        requiredPermissions: [
          {
            permissions: ["write"],
            resource: "organization",
          },
        ],
        surfaces: [
          {
            operationId: "parseTextDocumentVersion",
            type: "api",
          },
          {
            command: "documents parse-text",
            type: "harness",
          },
          {
            type: "workflow",
            workflowId: "documents.parse-text",
          },
        ],
        trustedActorTypes: ["workflow"],
        visibility: "public",
      })
    })
  )
})
