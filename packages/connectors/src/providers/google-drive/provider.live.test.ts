import { Effect } from "effect"
import { describe, expect, it } from "vitest"

import { buildConnectorConnectionRecord } from "../../testing/index.js"
import {
  createGoogleDriveProviderDefinition,
  createStaticGoogleDriveCredentialResolver,
  googleDriveDefaultCursorKey,
} from "./index.js"

const liveEnabled = process.env.GOOGLE_DRIVE_CONNECTOR_LIVE === "1"
const liveAccessToken = process.env.GOOGLE_DRIVE_CONNECTOR_ACCESS_TOKEN

describe.skipIf(!liveEnabled)("google drive connector provider live", () => {
  it("checks health and lists a first page with an explicit live access token", async () => {
    if (liveAccessToken === undefined || liveAccessToken.length === 0) {
      throw new Error(
        "GOOGLE_DRIVE_CONNECTOR_ACCESS_TOKEN is required when GOOGLE_DRIVE_CONNECTOR_LIVE=1."
      )
    }

    const connection = buildConnectorConnectionRecord({
      credentialRefId: "google_drive_live_access_token",
      credentialRefType: "test_fixture",
      providerId: "google_drive",
      status: "active",
    })
    const provider = createGoogleDriveProviderDefinition({
      credentialResolver: createStaticGoogleDriveCredentialResolver({
        accessToken: liveAccessToken,
      }),
      pageSize: 10,
    })

    const health = await Effect.runPromise(
      provider.checkHealthEffect({
        connection,
      })
    )
    const sync = await Effect.runPromise(
      provider.syncEffect({
        connection,
        cursor: null,
        cursorKey: null,
        mode: "full",
      })
    )

    expect(health.healthStatus).toBe("healthy")
    expect(sync.cursor?.key).toBe(googleDriveDefaultCursorKey)
    expect(Array.isArray(sync.resources)).toBe(true)
  })
})
