import { and, eq } from "drizzle-orm"
import { Effect } from "effect"

import type { ConnectorsProviderError } from "../../errors.js"
import type { ConnectorConnectionRecord } from "../../repository/index.js"
import type { ConnectorProviderOperation } from "../types.js"
import { createGoogleDriveProviderError } from "./errors.js"

export type GoogleDriveCredential = {
  readonly accessToken: string
  readonly accountId?: string | null
  readonly expiresAt?: Date | null
  readonly scope?: string | null
}

export type GoogleDriveCredentialResolver = {
  readonly resolveCredentialEffect: (
    connection: ConnectorConnectionRecord,
    operation: ConnectorProviderOperation
  ) => Effect.Effect<GoogleDriveCredential, ConnectorsProviderError>
}

export function createDefaultGoogleDriveCredentialResolver(): GoogleDriveCredentialResolver {
  return {
    resolveCredentialEffect: Effect.fn("connectors.googleDrive.auth.resolveCredential")(
      function* (connection, operation) {
        if (connection.credentialRefType !== "better_auth_account") {
          return yield* Effect.fail(
            createGoogleDriveProviderError({
              code: "GOOGLE_DRIVE_CREDENTIAL_REF_UNSUPPORTED",
              message:
                "Google Drive alpha supports better_auth_account credential references only.",
              operation,
            })
          )
        }

        const credentialOwnerUserId = connection.createdByUserId
        if (credentialOwnerUserId === null || credentialOwnerUserId.length === 0) {
          return yield* Effect.fail(
            createGoogleDriveProviderError({
              code: "GOOGLE_DRIVE_CREDENTIAL_OWNER_REQUIRED",
              message:
                "Google Drive better_auth_account credential references require a connection owner.",
              operation,
            })
          )
        }

        const account = yield* Effect.tryPromise({
          try: async () => {
            const [{ db }, schema] = await Promise.all([
              import("@repo/db/client"),
              import("@repo/db/schema"),
            ])
            const [record] = await db
              .select()
              .from(schema.account)
              .innerJoin(
                schema.member,
                and(
                  eq(schema.member.userId, schema.account.userId),
                  eq(schema.member.organizationId, connection.organizationId)
                )
              )
              .where(
                and(
                  eq(schema.account.id, connection.credentialRefId),
                  eq(schema.account.providerId, "google"),
                  eq(schema.account.userId, credentialOwnerUserId)
                )
              )
              .limit(1)

            return record?.account ?? null
          },
          catch: (cause) =>
            createGoogleDriveProviderError({
              code: "GOOGLE_DRIVE_CREDENTIAL_LOOKUP_FAILED",
              message:
                cause instanceof Error ? cause.message : "Google Drive credential lookup failed.",
              operation,
              retryable: false,
            }),
        })

        if (!account) {
          return yield* Effect.fail(
            createGoogleDriveProviderError({
              code: "GOOGLE_DRIVE_ACCOUNT_NOT_FOUND",
              message: `Google Drive credential account ${connection.credentialRefId} was not found.`,
              operation,
            })
          )
        }

        if (account.accessToken === null || account.accessToken.length === 0) {
          return yield* Effect.fail(
            createGoogleDriveProviderError({
              code: "GOOGLE_DRIVE_ACCESS_TOKEN_MISSING",
              message: `Google Drive credential account ${connection.credentialRefId} has no access token.`,
              operation,
            })
          )
        }

        if (account.accessTokenExpiresAt && account.accessTokenExpiresAt <= new Date()) {
          return yield* Effect.fail(
            createGoogleDriveProviderError({
              code: "GOOGLE_DRIVE_ACCESS_TOKEN_EXPIRED",
              message: `Google Drive credential account ${connection.credentialRefId} access token is expired.`,
              operation,
            })
          )
        }

        return {
          accessToken: account.accessToken,
          accountId: account.accountId,
          expiresAt: account.accessTokenExpiresAt,
          scope: account.scope,
        }
      }
    ),
  }
}

export function createStaticGoogleDriveCredentialResolver(
  credential: GoogleDriveCredential
): GoogleDriveCredentialResolver {
  return {
    resolveCredentialEffect: () => Effect.succeed(credential),
  }
}
