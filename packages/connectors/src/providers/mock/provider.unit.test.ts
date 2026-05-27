import { Effect } from "effect"
import { describe, expect, it } from "vitest"

import { ConnectorsProviderError } from "../../errors.js"
import { buildConnectorConnectionRecord } from "../../testing/index.js"
import { createMockConnectorProviderDefinition, mockConnectorDefaultCursorKey } from "./index.js"

describe("mock connector provider", () => {
  it("checks health deterministically from fixture credential references", async () => {
    const provider = createMockConnectorProviderDefinition()
    const healthy = await Effect.runPromise(
      provider.checkHealthEffect({
        connection: buildConnectorConnectionRecord({
          credentialRefId: "mock_fixture",
          providerId: "mock",
        }),
      })
    )
    const unhealthy = await Effect.runPromise(
      provider.checkHealthEffect({
        connection: buildConnectorConnectionRecord({
          credentialRefId: "mock_health_unhealthy",
          providerId: "mock",
        }),
      })
    )
    const error = await Effect.runPromise(
      Effect.flip(
        provider.checkHealthEffect({
          connection: buildConnectorConnectionRecord({
            credentialRefId: "mock_health_error",
            providerId: "mock",
          }),
        })
      )
    )

    expect(healthy).toMatchObject({
      healthStatus: "healthy",
    })
    expect(unhealthy).toMatchObject({
      healthStatus: "unhealthy",
    })
    expect(error).toBeInstanceOf(ConnectorsProviderError)
    expect(error).toMatchObject({
      code: "MOCK_HEALTH_ERROR",
      operation: "health",
      providerId: "mock",
    })
  })

  it("pages sync resources with a stable cursor", async () => {
    const provider = createMockConnectorProviderDefinition()
    const connection = buildConnectorConnectionRecord({
      credentialRefId: "mock_fixture",
      providerId: "mock",
    })
    const first = await Effect.runPromise(
      provider.syncEffect({
        connection,
        cursor: null,
        cursorKey: mockConnectorDefaultCursorKey,
        mode: "incremental",
      })
    )
    const second = await Effect.runPromise(
      provider.syncEffect({
        connection,
        cursor: {
          connectionId: connection.id,
          createdAt: new Date("2026-01-01T00:00:00.000Z"),
          cursorKey: mockConnectorDefaultCursorKey,
          cursorValueJson: first.cursor?.value ?? null,
          id: "conncursor_test",
          organizationId: connection.organizationId,
          providerId: "mock",
          updatedAt: new Date("2026-01-01T00:00:00.000Z"),
        },
        cursorKey: mockConnectorDefaultCursorKey,
        mode: "incremental",
      })
    )

    expect(first.resources).toHaveLength(2)
    expect(first.cursor).toEqual({
      key: mockConnectorDefaultCursorKey,
      value: {
        complete: false,
        fixtureVersion: "mock-fixture-v1",
        position: 2,
        total: 3,
      },
    })
    expect(second.resources).toHaveLength(1)
    expect(second.cursor?.value).toMatchObject({
      complete: true,
      position: 3,
    })
  })

  it("fetches fixture artifact content and normalizes missing resources as provider errors", async () => {
    const provider = createMockConnectorProviderDefinition()
    const connection = buildConnectorConnectionRecord({
      credentialRefId: "mock_fixture",
      providerId: "mock",
    })
    const artifact = await Effect.runPromise(
      provider.fetchArtifactEffect({
        connection,
        externalResource: {
          byteSize: 100,
          checksumSha256: "sha256:test",
          connectionId: connection.id,
          createdAt: new Date("2026-01-01T00:00:00.000Z"),
          displayName: "Security Policy.md",
          id: "connres_test",
          lastSeenAt: new Date("2026-01-01T00:00:00.000Z"),
          metadataJson: null,
          mimeType: "text/markdown",
          organizationId: connection.organizationId,
          parentProviderResourceId: null,
          providerId: "mock",
          providerModifiedAt: null,
          providerResourceId: "mock_file_security_policy",
          providerVersion: "rev_001",
          resourceType: "file",
          status: "active",
          updatedAt: new Date("2026-01-01T00:00:00.000Z"),
          webUrl: null,
        },
        kind: "source",
      })
    )
    const error = await Effect.runPromise(
      Effect.flip(
        provider.fetchArtifactEffect({
          connection,
          externalResource: {
            byteSize: null,
            checksumSha256: null,
            connectionId: connection.id,
            createdAt: new Date("2026-01-01T00:00:00.000Z"),
            displayName: "Missing.txt",
            id: "connres_missing",
            lastSeenAt: new Date("2026-01-01T00:00:00.000Z"),
            metadataJson: null,
            mimeType: "text/plain",
            organizationId: connection.organizationId,
            parentProviderResourceId: null,
            providerId: "mock",
            providerModifiedAt: null,
            providerResourceId: "mock_file_missing",
            providerVersion: null,
            resourceType: "file",
            status: "active",
            updatedAt: new Date("2026-01-01T00:00:00.000Z"),
            webUrl: null,
          },
          kind: "source",
        })
      )
    )

    expect(artifact).toMatchObject({
      contentType: "text/markdown",
      originalFilename: "Security Policy.md",
      providerVersion: "rev_001",
      status: "available",
    })
    expect(artifact.contentText).toContain("All customer data is encrypted")
    expect(error).toMatchObject({
      code: "MOCK_RESOURCE_NOT_FOUND",
      operation: "fetch_artifact",
      resourceId: "mock_file_missing",
    })
  })
})
