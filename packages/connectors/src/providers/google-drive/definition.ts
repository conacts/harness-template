import { createHash } from "node:crypto"

import { Effect } from "effect"

import type { ConnectorsProviderError } from "../../errors.js"
import type { ConnectorProviderDefinition } from "../types.js"
import {
  createDefaultGoogleDriveCredentialResolver,
  type GoogleDriveCredentialResolver,
} from "./auth.js"
import { createGoogleDriveClient, type GoogleDriveClient } from "./client.js"
import { appendGoogleDriveExportExtension, resolveGoogleDriveArtifactPlanEffect } from "./export.js"
import { createGoogleDriveProviderError, googleDriveProviderId } from "./errors.js"
import { createGoogleDriveMetadataText } from "./mapper.js"
import {
  googleDriveDefaultCursorKey,
  googleDriveDefaultPageSize,
  syncGoogleDriveConnectorEffect,
} from "./sync.js"

export type CreateGoogleDriveProviderDefinitionOptions = {
  readonly client?: GoogleDriveClient
  readonly credentialResolver?: GoogleDriveCredentialResolver
  readonly pageSize?: number
}

export function createGoogleDriveProviderDefinition(
  options: CreateGoogleDriveProviderDefinitionOptions = {}
): ConnectorProviderDefinition {
  const client = options.client ?? createGoogleDriveClient()
  const credentialResolver =
    options.credentialResolver ?? createDefaultGoogleDriveCredentialResolver()
  const pageSize = options.pageSize ?? googleDriveDefaultPageSize

  return {
    checkHealthEffect: Effect.fn("connectors.providers.googleDrive.health")(function* (input) {
      return yield* Effect.gen(function* () {
        const credential = yield* credentialResolver.resolveCredentialEffect(
          input.connection,
          "health"
        )
        const user = yield* client.getCurrentUserEffect(credential)

        return {
          healthMessage:
            user.emailAddress !== null &&
            user.emailAddress !== undefined &&
            user.emailAddress.length > 0
              ? `Google Drive account ${user.emailAddress} is reachable.`
              : "Google Drive account is reachable.",
          healthStatus: "healthy" as const,
        }
      }).pipe(
        Effect.catch((error) =>
          isGoogleDriveCredentialHealthError(error)
            ? Effect.succeed({
                healthMessage: error.message,
                healthStatus: "unhealthy" as const,
              })
            : Effect.fail(error)
        )
      )
    }),
    defaultCursorKey: googleDriveDefaultCursorKey,
    displayName: "Google Drive",
    fetchArtifactEffect: Effect.fn("connectors.providers.googleDrive.fetchArtifact")(
      function* (input) {
        const resource = input.externalResource

        if (resource.status === "deleted") {
          return yield* Effect.fail(
            createGoogleDriveProviderError({
              code: "GOOGLE_DRIVE_RESOURCE_DELETED",
              message: `Google Drive file ${resource.providerResourceId} is trashed or deleted.`,
              operation: "fetch_artifact",
              resourceId: resource.providerResourceId,
            })
          )
        }

        const plan = yield* resolveGoogleDriveArtifactPlanEffect({
          kind: input.kind,
          mimeType: resource.mimeType,
          resourceId: resource.providerResourceId,
        })

        if (plan.mode === "metadata") {
          const contentText = createGoogleDriveMetadataText({
            displayName: resource.displayName,
            mimeType: resource.mimeType,
            providerResourceId: resource.providerResourceId,
            providerVersion: resource.providerVersion,
            status: resource.status,
            webUrl: resource.webUrl,
          })
          const bytes = new TextEncoder().encode(contentText)

          return {
            byteSize: bytes.byteLength,
            checksumSha256: createSha256(bytes),
            contentText,
            contentType: plan.contentType,
            kind: input.kind,
            metadata: {
              googleDriveFileId: resource.providerResourceId,
              mode: plan.mode,
            },
            originalFilename: appendGoogleDriveExportExtension(
              resource.displayName,
              plan.extension
            ),
            providerVersion: resource.providerVersion,
            status: "available",
          }
        }

        const credential = yield* credentialResolver.resolveCredentialEffect(
          input.connection,
          "fetch_artifact"
        )
        const content =
          plan.mode === "export"
            ? yield* client.exportFileEffect(credential, {
                fileId: resource.providerResourceId,
                mimeType: plan.contentType,
              })
            : yield* client.downloadFileEffect(credential, {
                fileId: resource.providerResourceId,
              })
        const contentText = new TextDecoder().decode(content.bytes)

        return {
          byteSize: content.bytes.byteLength,
          checksumSha256: createSha256(content.bytes),
          contentText,
          contentType: plan.contentType,
          kind: input.kind,
          metadata: {
            googleDriveFileId: resource.providerResourceId,
            mode: plan.mode,
            responseContentType: content.contentType,
          },
          originalFilename: appendGoogleDriveExportExtension(resource.displayName, plan.extension),
          providerVersion: resource.providerVersion,
          status: "available",
        }
      }
    ),
    id: googleDriveProviderId,
    syncEffect: (input) =>
      syncGoogleDriveConnectorEffect(
        {
          client,
          credentialResolver,
          pageSize,
        },
        input
      ),
  }
}

function isGoogleDriveCredentialHealthError(error: ConnectorsProviderError): boolean {
  return googleDriveCredentialHealthErrorCodes.has(error.code)
}

const googleDriveCredentialHealthErrorCodes = new Set([
  "GOOGLE_DRIVE_ACCESS_TOKEN_EXPIRED",
  "GOOGLE_DRIVE_ACCESS_TOKEN_MISSING",
  "GOOGLE_DRIVE_ACCOUNT_NOT_FOUND",
  "GOOGLE_DRIVE_CREDENTIAL_REF_UNSUPPORTED",
  "GOOGLE_DRIVE_CREDENTIAL_REVOKED",
])

export const googleDriveProviderDefinition = createGoogleDriveProviderDefinition()

function createSha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex")
}
