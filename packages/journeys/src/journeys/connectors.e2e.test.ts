import { Effect } from "effect"

import {
  createConnectorMaterializationEvidenceFlow,
  expectAuditActionsFlow,
  expectJourneyApiFailureEffect,
  expectRejectedJourneyStepEffect,
} from "../flows/index.js"
import { withOrganizationAdminWorkspaceJourneyEffect } from "../scenario.js"
import {
  checkConnectorConnectionHealthStep,
  createConnectorConnectionStep,
  createDocumentStep,
  getConnectorMaterializationMutationStateStep,
  listConnectorExternalResourcesStep,
  materializeConnectorArtifactStep,
  startConnectorSyncStep,
} from "../steps/index.js"
import { JourneyAssertionError } from "../errors.js"
import { describe, expect, test } from "../test.js"
import { connectorJourneyPermissions } from "./connectors-permissions.js"

describe("connectors API journey", () => {
  test("materializes a mock connector artifact, parses it, and attaches evidence", async () => {
    const result = await Effect.runPromise(
      withOrganizationAdminWorkspaceJourneyEffect(
        {
          permissions: connectorJourneyPermissions,
        },
        (scenario) =>
          Effect.gen(function* () {
            const connector = yield* createConnectorMaterializationEvidenceFlow({ scenario })
            const audit = yield* expectAuditActionsFlow({
              expectedActions: [
                "connector.artifact.fetched",
                "connector.connection.created",
                "connector.connection.health.checked",
                "connector.sync.completed",
                "connector.sync.started",
                "document.created",
                "document.parse.completed",
                "document.parse.started",
                "document.version.created",
                "evidence.citation.attached",
                "evidence.claim.created",
                "workspace.created",
              ],
              organizationId: scenario.organizationId,
            })

            return {
              ...connector,
              auditActions: audit.actions,
              scenario,
            }
          })
      )
    )

    expect(result.connection.providerId).toBe("mock")
    expect(result.syncJob.status).toBe("completed")
    expect(result.resource.providerResourceId).toBe("mock_file_security_policy")
    expect(result.fetched.status).toBe("available")
    expect(result.fetched.contentType).toBe("text/markdown")
    expect(result.fetched.contentText).toContain("All customer data is encrypted at rest")
    expect(result.materialized.storageObject.organizationId).toBe(result.scenario.organizationId)
    expect(result.materialized.storageObject.status).toBe("available")
    expect(result.materialized.storageObject.contentType).toBe("text/markdown")
    expect(result.materialized.documentVersion.documentId).toBe(result.document.id)
    expect(result.materialized.documentVersion.sourceType).toBe("connector")
    expect(result.materialized.documentVersion.storageObjectId).toBe(
      result.materialized.storageObject.id
    )
    expect(result.parsed.parseRun.status).toBe("completed")
    expect(result.parsed.chunks.map((chunk) => chunk.contentText)).toEqual([
      "Security Policy",
      "All customer data is encrypted at rest and in transit.\nAccess reviews are completed every quarter.",
    ])
    expect(result.chunk.contentText).toContain("All customer data is encrypted at rest")
    expect(result.chunks.chunks.map((chunk) => chunk.id)).toContain(result.chunk.id)
    expect(result.claim.sourceResourceId).toBe(result.document.id)
    expect(result.claim.workspaceId).toBe(result.scenario.workspaceId)
    expect(result.citation.evidenceClaimId).toBe(result.claim.id)
    expect(result.citation.documentChunkId).toBe(result.chunk.id)
    expect(result.citation.documentSourceSpanId).toBe(result.sourceSpan.id)
    expect(result.auditActions).toEqual(
      expect.arrayContaining([
        "connector.artifact.fetched",
        "connector.connection.created",
        "connector.connection.health.checked",
        "connector.sync.completed",
        "connector.sync.started",
        "document.created",
        "document.parse.completed",
        "document.parse.started",
        "document.version.created",
        "evidence.citation.attached",
        "evidence.claim.created",
        "workspace.created",
      ])
    )
  })

  test("denies a substituted foreign document before materialization side effects", async () => {
    const result = await Effect.runPromise(
      withOrganizationAdminWorkspaceJourneyEffect(
        { permissions: connectorJourneyPermissions },
        (scenario) =>
          withOrganizationAdminWorkspaceJourneyEffect({}, (foreignScenario) =>
            Effect.gen(function* () {
              const foreignDocument = yield* Effect.promise(() =>
                createDocumentStep(foreignScenario.api, {
                  organizationId: foreignScenario.organizationId,
                  title: "Foreign connector target",
                })
              )
              const createdConnection = yield* Effect.promise(() =>
                createConnectorConnectionStep(scenario.api, {
                  credentialRef: {
                    id: "mock_fixture",
                    type: "test_fixture",
                  },
                  displayName: "Mock denial drive",
                  organizationId: scenario.organizationId,
                  providerId: "mock",
                })
              )
              const connection = yield* Effect.promise(() =>
                checkConnectorConnectionHealthStep(scenario.api, {
                  connectionId: createdConnection.id,
                  values: {
                    organizationId: scenario.organizationId,
                  },
                })
              )
              yield* Effect.promise(() =>
                startConnectorSyncStep(scenario.api, {
                  connectionId: connection.id,
                  values: {
                    mode: "full",
                    organizationId: scenario.organizationId,
                  },
                })
              )
              const resources = yield* Effect.promise(() =>
                listConnectorExternalResourcesStep(scenario.api, {
                  connectionId: connection.id,
                  organizationId: scenario.organizationId,
                })
              )
              const resource = resources.resources.find(
                (candidate) => candidate.providerResourceId === "mock_file_security_policy"
              )

              if (!resource) {
                return yield* Effect.fail(
                  new JourneyAssertionError({
                    actual: resources.resources.map((candidate) => candidate.providerResourceId),
                    expectation: "mock_file_security_policy",
                    label: "foreign target denial connector resource",
                  })
                )
              }

              const denial = yield* expectJourneyApiFailureEffect(
                yield* expectRejectedJourneyStepEffect(
                  "reject connector materialization with foreign document",
                  () =>
                    materializeConnectorArtifactStep(scenario.api, {
                      externalResourceId: resource.id,
                      values: {
                        documentId: foreignDocument.id,
                        organizationId: scenario.organizationId,
                      },
                    }),
                  {
                    onUnexpectedSuccess: (actual) => {
                      scenario.trackStorageObjectId(actual.storageObject.id)
                    },
                  }
                ),
                {
                  code: "CONNECTOR_MATERIALIZATION_TARGET_NOT_FOUND",
                  error: "Documents document was not found.",
                  label: "foreign connector materialization target denial response",
                  status: 404,
                }
              )
              const mutationState = yield* Effect.promise(() =>
                getConnectorMaterializationMutationStateStep({
                  organizationId: scenario.organizationId,
                })
              )

              return { denial, mutationState }
            })
          )
      )
    )

    expect(result.denial).toEqual({
      code: "CONNECTOR_MATERIALIZATION_TARGET_NOT_FOUND",
      status: 404,
    })
    expect(result.mutationState).toEqual({
      auditActions: [],
      connectorArtifactIds: [],
      documentVersionIds: [],
      storageObjectIds: [],
    })
  })
})
