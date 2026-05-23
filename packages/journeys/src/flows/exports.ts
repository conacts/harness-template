import { Effect } from "effect"

import { JourneyAssertionError, type JourneyError } from "../errors.js"
import type { OrganizationAdminWorkspaceJourney } from "../scenario.js"
import {
  createExportStep,
  getExportStep,
  getStorageObjectStep,
  listExportsStep,
  type ExportArtifactJourneyStep,
  type ExportListJourneyStep,
  type StorageObjectJourneyStep,
} from "../steps/index.js"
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

function requireStorageObjectIdEffect(
  exportArtifact: ExportArtifactJourneyStep
): Effect.Effect<string, JourneyAssertionError> {
  if (exportArtifact.storageObjectId) {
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
