import { Effect } from "effect"

import { JourneyAssertionError, type JourneyError } from "../errors.js"
import type { OrganizationAdminWorkspaceJourney } from "../scenario.js"
import {
  createExportStep,
  getExportMutationStateStep,
  getExportStep,
  getStorageObjectStep,
  listExportsStep,
  type ExportArtifactJourneyStep,
  type ExportListJourneyStep,
  type ExportMutationStateJourneyStep,
  type StorageObjectJourneyStep,
} from "../steps/index.js"
import {
  expectJourneyApiFailureEffect,
  expectRejectedJourneyStepEffect,
  type ExpectedJourneyApiFailure,
} from "./api-failure.js"
import { createEvidenceSupportFlow, type CreateEvidenceSupportFlowResult } from "./evidence.js"
import { runJourneyStepEffect } from "./effect.js"

export type CreateMarkdownExportFlowInput = {
  readonly scenario: OrganizationAdminWorkspaceJourney
}

export type CreateMarkdownExportFlowResult = {
  readonly evidence: CreateEvidenceSupportFlowResult
  readonly exportArtifact: ExportArtifactJourneyStep
  readonly exports: ExportListJourneyStep
  readonly loadedExport: ExportArtifactJourneyStep
  readonly storageObject: StorageObjectJourneyStep
}

export type CreateMarkdownExportFlow = (
  input: CreateMarkdownExportFlowInput
) => Effect.Effect<CreateMarkdownExportFlowResult, JourneyError>

export type ExpectMarkdownExportAccessDeniedFlowResult = {
  readonly denial: ExpectedJourneyApiFailure
  readonly mutationState: ExportMutationStateJourneyStep
}

export type ExpectMarkdownExportAccessDeniedFlow = (
  input: CreateMarkdownExportFlowInput
) => Effect.Effect<ExpectMarkdownExportAccessDeniedFlowResult, JourneyError>

export type ExpectMarkdownExportForeignSourceDeniedFlowInput = {
  readonly scenario: OrganizationAdminWorkspaceJourney
  readonly sourceResource: {
    readonly id: string
    readonly type: "evidence_claim"
  }
}

export const expectMarkdownExportForeignSourceDeniedFlow = Effect.fn(
  "journeys.flows.expectMarkdownExportForeignSourceDenied"
)(function* (input: ExpectMarkdownExportForeignSourceDeniedFlowInput) {
  const denied = yield* expectJourneyApiFailureEffect(
    yield* expectRejectedJourneyStepEffect("reject markdown export with foreign source", () =>
      createExportStep(input.scenario.api, {
        format: "markdown",
        input: {
          body: "## Foreign Export\n\nThis request must not render or store bytes.",
          title: "Foreign Export",
        },
        organizationId: input.scenario.organizationId,
        sourceResource: input.sourceResource,
        title: "Foreign Export",
        workspaceId: input.scenario.workspaceId,
      })
    ),
    {
      code: "EXPORT_SOURCE_RESOURCE_NOT_FOUND",
      error: "Export source resource evidence_claim was not found.",
      label: "foreign export source denial response",
      status: 404,
    }
  )
  const mutationState = yield* runJourneyStepEffect(
    "read foreign source export mutation state",
    () => getExportMutationStateStep({ organizationId: input.scenario.organizationId })
  )

  return { denial: denied, mutationState }
})

export const createMarkdownExportFlow: CreateMarkdownExportFlow = Effect.fn(
  "journeys.flows.createMarkdownExport"
)(function* (input: CreateMarkdownExportFlowInput) {
  const { scenario } = input
  const evidence = yield* createEvidenceSupportFlow({ scenario })
  const exportArtifact = yield* runJourneyStepEffect("create markdown export", () =>
    createExportStep(scenario.api, {
      format: "markdown",
      input: {
        body: [
          "## Supported Evidence",
          "",
          `Evidence claim ${evidence.claim.id} is ${evidence.supportedClaim.supportStatus}.`,
          `Citation ${evidence.citation.id} supports the source document chunk.`,
        ].join("\n"),
        title: "Evidence Export",
      },
      organizationId: scenario.organizationId,
      sourceResource: {
        id: evidence.claim.id,
        type: "evidence_claim",
      },
      title: "Evidence Export",
      workspaceId: scenario.workspaceId,
    })
  )
  const storageObjectId = yield* requireStorageObjectIdEffect(exportArtifact)

  scenario.trackStorageObjectId(storageObjectId)

  const storageObject = yield* runJourneyStepEffect("get export storage object", () =>
    getStorageObjectStep({
      organizationId: scenario.organizationId,
      storageObjectId,
    })
  )
  const loadedExport = yield* runJourneyStepEffect("get markdown export", () =>
    getExportStep(scenario.api, {
      exportId: exportArtifact.id,
      query: {
        organizationId: scenario.organizationId,
      },
    })
  )
  const exports = yield* runJourneyStepEffect("list markdown exports", () =>
    listExportsStep(scenario.api, {
      limit: 10,
      organizationId: scenario.organizationId,
      workspaceId: scenario.workspaceId,
    })
  )

  return {
    evidence,
    exportArtifact,
    exports,
    loadedExport,
    storageObject,
  }
})

export const expectMarkdownExportAccessDeniedFlow: ExpectMarkdownExportAccessDeniedFlow = Effect.fn(
  "journeys.flows.expectMarkdownExportAccessDenied"
)(function* (input: CreateMarkdownExportFlowInput) {
  const { scenario } = input
  const denied = yield* expectJourneyApiFailureEffect(
    yield* expectRejectedJourneyStepEffect(
      "reject markdown export without export create permission",
      () =>
        createExportStep(scenario.api, {
          format: "markdown",
          input: {
            body: "## Denied Export\n\nThis request should not render or store bytes.",
            title: "Denied Export",
          },
          organizationId: scenario.organizationId,
          sourceResource: {
            id: "denied_export_source",
            type: "evidence_claim",
          },
          title: "Denied Export",
          workspaceId: scenario.workspaceId,
        }),
      {
        onUnexpectedSuccess: (exportArtifact) => {
          if (
            exportArtifact.storageObjectId !== null &&
            exportArtifact.storageObjectId.length > 0
          ) {
            scenario.trackStorageObjectId(exportArtifact.storageObjectId)
          }
        },
      }
    ),
    {
      code: "EXPORT_ACCESS_DENIED",
      error: "API key is missing required permission export_artifact:create.",
      label: "export access denial response",
      status: 403,
    }
  )
  const mutationState = yield* runJourneyStepEffect("read denied export mutation state", () =>
    getExportMutationStateStep({
      organizationId: scenario.organizationId,
    })
  )

  return {
    denial: denied,
    mutationState,
  }
})

function requireStorageObjectIdEffect(
  exportArtifact: ExportArtifactJourneyStep
): Effect.Effect<string, JourneyAssertionError> {
  if (exportArtifact.storageObjectId !== null && exportArtifact.storageObjectId.length > 0) {
    return Effect.succeed(exportArtifact.storageObjectId)
  }

  return Effect.fail(
    new JourneyAssertionError({
      actual: exportArtifact,
      expectation: "completed export has storageObjectId",
      label: "export artifact storage object",
    })
  )
}
