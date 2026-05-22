import { describe, it } from "vitest"
import assert from "node:assert/strict"

import {
  documentParseRunStatusValues,
  documentSourceSpanKindValues,
  documentSourceTypeValues,
  documentStatusValues,
  documentVersionStatusValues,
} from "@repo/db/schema"

import {
  documentParseRunStatuses,
  documentSourceSpanKinds,
  documentSourceTypes,
  documentStatuses,
  documentVersionStatuses,
} from "./documents.js"

describe("documents database vocabulary", () => {
  it("matches package document constants", () => {
    assert.deepStrictEqual([...documentSourceTypes], [...documentSourceTypeValues])
    assert.deepStrictEqual([...documentStatuses], [...documentStatusValues])
    assert.deepStrictEqual([...documentVersionStatuses], [...documentVersionStatusValues])
    assert.deepStrictEqual([...documentParseRunStatuses], [...documentParseRunStatusValues])
    assert.deepStrictEqual([...documentSourceSpanKinds], [...documentSourceSpanKindValues])
  })
})
