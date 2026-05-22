import { describe, it } from "vitest"
import assert from "node:assert/strict"

import { evidenceCitationRelationValues, evidenceClaimSupportStatusValues } from "@repo/db/schema"

import { evidenceCitationRelations, evidenceClaimSupportStatuses } from "./evidence.js"

describe("evidence database vocabulary", () => {
  it("matches package evidence constants", () => {
    assert.deepStrictEqual([...evidenceClaimSupportStatuses], [...evidenceClaimSupportStatusValues])
    assert.deepStrictEqual([...evidenceCitationRelations], [...evidenceCitationRelationValues])
  })
})
