import { Effect } from "effect"
import { afterEach, describe, expect, it, type Mock, vi } from "vitest"

import { ConnectorsProviderError } from "../../errors.js"
import { buildConnectorConnectionRecord } from "../../testing/index.js"
import {
  createDefaultGoogleDriveCredentialResolver,
  createStaticGoogleDriveCredentialResolver,
} from "./auth.js"

describe("google drive credential resolvers", () => {
  afterEach(() => {
    vi.doUnmock("@repo/db/client")
    vi.doUnmock("@repo/db/schema")
  })

  it("resolves static credentials for provider tests", async () => {
    const resolver = createStaticGoogleDriveCredentialResolver({
      accessToken: "access_token_test",
      accountId: "google_account_1",
      scope: "https://www.googleapis.com/auth/drive.readonly",
    })

    const credential = await Effect.runPromise(
      resolver.resolveCredentialEffect(
        buildConnectorConnectionRecord({
          credentialRefId: "account_google_test",
          credentialRefType: "better_auth_account",
          providerId: "google_drive",
        }),
        "health"
      )
    )

    expect(credential).toEqual({
      accessToken: "access_token_test",
      accountId: "google_account_1",
      scope: "https://www.googleapis.com/auth/drive.readonly",
    })
  })

  it("rejects unsupported stable credential reference types before DB lookup", async () => {
    const resolver = createDefaultGoogleDriveCredentialResolver()

    const error = await Effect.runPromise(
      Effect.flip(
        resolver.resolveCredentialEffect(
          buildConnectorConnectionRecord({
            credentialRefId: "mock_fixture",
            credentialRefType: "test_fixture",
            providerId: "google_drive",
          }),
          "sync"
        )
      )
    )

    expect(error).toBeInstanceOf(ConnectorsProviderError)
    expect(error).toMatchObject({
      code: "GOOGLE_DRIVE_CREDENTIAL_REF_UNSUPPORTED",
      operation: "sync",
      providerId: "google_drive",
    })
  })

  it("requires a connection owner for Better Auth account lookup", async () => {
    const resolver = createDefaultGoogleDriveCredentialResolver()

    const error = await Effect.runPromise(
      Effect.flip(
        resolver.resolveCredentialEffect(
          buildConnectorConnectionRecord({
            credentialRefId: "account_google_test",
            credentialRefType: "better_auth_account",
            createdByUserId: null,
            organizationId: "org_scoped",
            providerId: "google_drive",
          }),
          "sync"
        )
      )
    )

    expect(error).toBeInstanceOf(ConnectorsProviderError)
    expect(error).toMatchObject({
      code: "GOOGLE_DRIVE_CREDENTIAL_OWNER_REQUIRED",
      operation: "sync",
      providerId: "google_drive",
    })
  })

  it("scopes Better Auth account lookup through connection owner and organization membership", async () => {
    type AccountRow = {
      readonly account: {
        readonly accessToken: string
        readonly accessTokenExpiresAt: Date | null
        readonly accountId: string
        readonly scope: string
      }
    }
    type QueryMock = {
      readonly from: Mock<(table: unknown) => QueryMock>
      readonly innerJoin: Mock<(table: unknown, condition: unknown) => QueryMock>
      readonly limit: Mock<(count: number) => Promise<readonly AccountRow[]>>
      readonly where: Mock<(condition: unknown) => QueryMock>
    }
    const schema = {
      account: {
        id: "account.id",
        providerId: "account.providerId",
        userId: "account.userId",
      },
      member: {
        organizationId: "member.organizationId",
        userId: "member.userId",
      },
    }
    const query: QueryMock = {
      from: vi.fn<(table: unknown) => QueryMock>(() => query),
      innerJoin: vi.fn<(table: unknown, condition: unknown) => QueryMock>(() => query),
      limit: vi.fn<(count: number) => Promise<readonly AccountRow[]>>(async () => [
        {
          account: {
            accessToken: "access_token_test",
            accessTokenExpiresAt: null,
            accountId: "google_account_1",
            scope: "https://www.googleapis.com/auth/drive.readonly",
          },
        },
      ]),
      where: vi.fn<(condition: unknown) => QueryMock>(() => query),
    }
    const db = {
      select: vi.fn<() => QueryMock>(() => query),
    }

    vi.doMock("@repo/db/client", () => ({ db }))
    vi.doMock("@repo/db/schema", () => schema)

    const resolver = createDefaultGoogleDriveCredentialResolver()
    const credential = await Effect.runPromise(
      resolver.resolveCredentialEffect(
        buildConnectorConnectionRecord({
          credentialRefId: "account_google_test",
          credentialRefType: "better_auth_account",
          createdByUserId: "user_owner",
          organizationId: "org_scoped",
          providerId: "google_drive",
        }),
        "sync"
      )
    )

    expect(credential).toEqual({
      accessToken: "access_token_test",
      accountId: "google_account_1",
      expiresAt: null,
      scope: "https://www.googleapis.com/auth/drive.readonly",
    })
    expect(query.innerJoin).toHaveBeenCalledWith(schema.member, expect.anything())
    expect(JSON.stringify(query.where.mock.calls[0]?.[0])).toContain("user_owner")
  })
})
