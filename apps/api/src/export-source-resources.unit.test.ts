import { DocumentsNotFoundError } from "@repo/documents"
import type { DocumentRecord } from "@repo/documents"
import {
  ExportSourceResourceNotFoundError,
  type ExportSourceResourceValidationInput,
} from "@repo/exports"
import { Effect } from "effect"
import { describe, expect, it, vi } from "vitest"

import {
  createApiExportSourceResourceValidator,
  type ApiExportSourceResourceOwnerServices,
} from "./export-source-resources.js"

const baseInput = {
  authorization: {
    actor: {
      organizationId: "org_1",
      type: "user" as const,
      userId: "user_1",
      workspaceId: "workspace_1",
    },
  },
  organizationId: "org_1",
  sourceResource: {
    id: "eclaim_1",
    type: "evidence_claim",
  },
  workspaceId: "workspace_1",
} satisfies ExportSourceResourceValidationInput

describe("API export source resource composition", () => {
  it("dispatches Evidence, Documents, and Agents source types through owner services", async () => {
    const getAgentResourceLinkTargetEffect = vi.fn<
      ApiExportSourceResourceOwnerServices["agents"]["getAgentResourceLinkTargetEffect"]
    >((input) =>
      Effect.succeed({
        id: input.resourceId,
        organizationId: input.organizationId,
        workspaceId: "workspace_1",
      })
    )
    const getDocumentEffect = vi.fn<
      ApiExportSourceResourceOwnerServices["documents"]["getDocumentEffect"]
    >(() => Effect.succeed(buildDocumentRecord()))
    const getClaimLinkTargetEffect = vi.fn<
      ApiExportSourceResourceOwnerServices["evidence"]["getClaimLinkTargetEffect"]
    >(() =>
      Effect.succeed({
        id: "eclaim_1",
        organizationId: "org_1",
        workspaceId: "workspace_1",
      })
    )
    const validator = createApiExportSourceResourceValidator({
      agents: { getAgentResourceLinkTargetEffect },
      documents: { getDocumentEffect },
      evidence: { getClaimLinkTargetEffect },
    })

    for (const type of ["evidence_claim", "document", "agent_run", "agent_artifact"] as const) {
      await Effect.runPromise(
        validator.validateEffect({
          ...baseInput,
          sourceResource: { id: `${type}_1`, type },
        })
      )
    }

    expect(getClaimLinkTargetEffect).toHaveBeenCalledTimes(1)
    expect(getDocumentEffect).toHaveBeenCalledTimes(1)
    expect(getAgentResourceLinkTargetEffect).toHaveBeenCalledTimes(2)
    expect(getAgentResourceLinkTargetEffect).toHaveBeenNthCalledWith(1, {
      organizationId: "org_1",
      resourceId: "agent_run_1",
      resourceType: "agent_run",
    })
    expect(getAgentResourceLinkTargetEffect).toHaveBeenNthCalledWith(2, {
      organizationId: "org_1",
      resourceId: "agent_artifact_1",
      resourceType: "agent_artifact",
    })
  })

  it.each([
    [
      "document",
      () =>
        createApiExportSourceResourceValidator({
          documents: {
            getDocumentEffect: () =>
              Effect.fail(
                new DocumentsNotFoundError({
                  resourceId: "document_foreign",
                  resourceType: "document",
                })
              ),
          },
        }),
    ],
    [
      "evidence_claim",
      () =>
        createApiExportSourceResourceValidator({
          evidence: { getClaimLinkTargetEffect: () => Effect.succeed(null) },
        }),
    ],
    [
      "agent_run",
      () =>
        createApiExportSourceResourceValidator({
          agents: { getAgentResourceLinkTargetEffect: () => Effect.succeed(null) },
        }),
    ],
  ] as const)(
    "hides missing or foreign %s owner results",
    async (resourceType, createValidator) => {
      const error = await Effect.runPromise(
        Effect.flip(
          createValidator().validateEffect({
            ...baseInput,
            sourceResource: { id: `${resourceType}_foreign`, type: resourceType },
          })
        )
      )

      expect(error).toBeInstanceOf(ExportSourceResourceNotFoundError)
      expect(error.message).toBe(`Export source resource ${resourceType} was not found.`)
    }
  )
})

function buildDocumentRecord(): DocumentRecord {
  const now = new Date("2026-07-01T00:00:00.000Z")
  return {
    createdAt: now,
    createdByUserId: "user_1",
    description: null,
    id: "document_1",
    organizationId: "org_1",
    sourceType: "fixture",
    status: "active",
    title: "Document",
    updatedAt: now,
  }
}
