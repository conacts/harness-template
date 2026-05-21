import { Effect } from "effect"

import { StorageBlobKeyError } from "../errors.js"

export const assertStorageProviderObjectKeyEffect = Effect.fn("storage.provider.assertObjectKey")(
  function* (objectKey: string) {
    if (!objectKey.trim()) {
      return yield* Effect.fail(
        new StorageBlobKeyError({
          field: "objectKey",
          message: "Storage provider operations require a non-empty object key.",
          objectKey,
        })
      )
    }

    if (objectKey !== objectKey.trim()) {
      return yield* Effect.fail(
        new StorageBlobKeyError({
          field: "objectKey",
          message: "Storage provider object keys cannot start or end with whitespace.",
          objectKey,
        })
      )
    }

    if (objectKey.startsWith("/") || objectKey.endsWith("/")) {
      return yield* Effect.fail(
        new StorageBlobKeyError({
          field: "objectKey",
          message: "Storage provider object keys cannot start or end with a slash.",
          objectKey,
        })
      )
    }

    if (objectKey.includes("\\") || objectKey.includes("//")) {
      return yield* Effect.fail(
        new StorageBlobKeyError({
          field: "objectKey",
          message: "Storage provider object keys must use normalized forward-slash paths.",
          objectKey,
        })
      )
    }

    if (objectKey.split("/").includes("..")) {
      return yield* Effect.fail(
        new StorageBlobKeyError({
          field: "objectKey",
          message: "Storage provider object keys cannot contain parent-directory segments.",
          objectKey,
        })
      )
    }
  }
)
