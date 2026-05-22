import { describe, it } from "vitest"
import assert from "node:assert/strict"

import {
  aiGenerationModeValues,
  aiGenerationOperationKindValues,
  aiGenerationStatusValues,
} from "@repo/db/schema"

import { aiOperationKinds, aiOperationModes, aiOperationStatuses } from "./operations.js"

describe("AI database vocabulary", () => {
  it("matches package operation constants", () => {
    assert.deepStrictEqual([...aiOperationKinds], [...aiGenerationOperationKindValues])
    assert.deepStrictEqual([...aiOperationModes], [...aiGenerationModeValues])
    assert.deepStrictEqual([...aiOperationStatuses], [...aiGenerationStatusValues])
  })
})
