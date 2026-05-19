import { describe, expect, it } from "vitest"

import { blobReadWriteTokenSchema, createStorageEnv, getBlobReadWriteToken } from "./env.js"

describe("blobReadWriteTokenSchema", () => {
  it("accepts non-empty Vercel Blob tokens", () => {
    expect(blobReadWriteTokenSchema.parse("vercel_blob_rw_token")).toBe("vercel_blob_rw_token")
  })

  it("rejects wrong prefixes, whitespace, and placeholder characters", () => {
    expect(() => blobReadWriteTokenSchema.parse("blob_rw_token")).toThrow(
      "Expected a Vercel Blob read/write token"
    )
    expect(() => blobReadWriteTokenSchema.parse("vercel_blob_rw_")).toThrow(
      "Expected a Vercel Blob read/write token"
    )
    expect(() => blobReadWriteTokenSchema.parse("vercel_blob_rw_token value")).toThrow(
      "Expected a Vercel Blob read/write token"
    )
    expect(() => blobReadWriteTokenSchema.parse("vercel_blob_rw_*****")).toThrow(
      "Expected a Vercel Blob read/write token"
    )
  })
})

describe("getBlobReadWriteToken", () => {
  it("throws when the storage write token is missing", () => {
    expect(() => getBlobReadWriteToken(createStorageEnv({}))).toThrow(
      "BLOB_READ_WRITE_TOKEN is required for storage writes."
    )
  })

  it("returns the storage write token when configured", () => {
    expect(
      getBlobReadWriteToken(
        createStorageEnv({
          BLOB_READ_WRITE_TOKEN: "vercel_blob_rw_token",
        })
      )
    ).toBe("vercel_blob_rw_token")
  })
})
