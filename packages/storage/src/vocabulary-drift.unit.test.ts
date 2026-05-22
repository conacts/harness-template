import { describe, it } from "vitest"
import assert from "node:assert/strict"

import {
  storageObjectOwnerTypeValues,
  storageObjectProviderValues,
  storageObjectPurposeValues,
  storageObjectStatusValues,
  storageObjectVisibilityValues,
} from "@repo/db/schema"

import {
  STORAGE_OBJECT_OWNER_TYPES,
  STORAGE_OBJECT_PROVIDERS,
  STORAGE_OBJECT_PURPOSES,
  STORAGE_OBJECT_STATUSES,
  STORAGE_OBJECT_VISIBILITIES,
} from "./objects.js"

describe("storage database vocabulary", () => {
  it("matches package storage object constants", () => {
    assert.deepStrictEqual([...STORAGE_OBJECT_OWNER_TYPES], [...storageObjectOwnerTypeValues])
    assert.deepStrictEqual([...STORAGE_OBJECT_PROVIDERS], [...storageObjectProviderValues])
    assert.deepStrictEqual([...STORAGE_OBJECT_PURPOSES], [...storageObjectPurposeValues])
    assert.deepStrictEqual([...STORAGE_OBJECT_STATUSES], [...storageObjectStatusValues])
    assert.deepStrictEqual([...STORAGE_OBJECT_VISIBILITIES], [...storageObjectVisibilityValues])
  })
})
