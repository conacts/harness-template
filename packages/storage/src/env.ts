import { createEnv } from "@t3-oss/env-core"
import { z } from "zod"

export type BlobReadWriteToken = `vercel_blob_rw_${string}`

export const blobReadWriteTokenSchema = z.custom<BlobReadWriteToken>(
  (value) =>
    typeof value === "string" &&
    value.startsWith("vercel_blob_rw_") &&
    value.length > "vercel_blob_rw_".length &&
    !/\s/.test(value) &&
    !value.includes("*"),
  {
    message:
      "Expected a Vercel Blob read/write token starting with vercel_blob_rw_, with no whitespace or placeholder characters.",
  }
)

export type StorageRuntimeEnv = {
  readonly BLOB_READ_WRITE_TOKEN?: string
}

export const createStorageEnv = (runtimeEnv: StorageRuntimeEnv = process.env) =>
  createEnv({
    server: {
      BLOB_READ_WRITE_TOKEN: blobReadWriteTokenSchema.optional(),
    },
    runtimeEnvStrict: {
      BLOB_READ_WRITE_TOKEN: runtimeEnv.BLOB_READ_WRITE_TOKEN,
    },
    emptyStringAsUndefined: true,
    onValidationError: (issues) => {
      throw new Error(
        [
          "Invalid storage environment.",
          ...issues.map((issue) => {
            const issuePath =
              issue.path
                ?.map((segment) => String(typeof segment === "object" ? segment.key : segment))
                .join(".") ?? ""
            const path = issuePath.length > 0 ? issuePath : "environment"

            return `- ${path}: ${issue.message}`
          }),
        ].join("\n")
      )
    },
  })

export type StorageEnv = ReturnType<typeof createStorageEnv>

export const env = new Proxy({} as StorageEnv, {
  get: (_target, property) => Reflect.get(createStorageEnv(), property),
})

export function getBlobReadWriteToken(
  storageEnv: StorageEnv = createStorageEnv()
): BlobReadWriteToken {
  if (
    storageEnv.BLOB_READ_WRITE_TOKEN === undefined ||
    storageEnv.BLOB_READ_WRITE_TOKEN.length === 0
  ) {
    throw new Error("BLOB_READ_WRITE_TOKEN is required for storage writes.")
  }

  return storageEnv.BLOB_READ_WRITE_TOKEN
}
