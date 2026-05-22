import { describe, it } from "vitest"
import assert from "node:assert/strict"

import {
  chatActorTypeValues,
  chatMessageRoleValues,
  chatMessageSourceValues,
  chatOriginValues,
  chatParticipantTypeValues,
  chatStatusValues,
  chatStreamStatusValues,
  chatVisibilityValues,
} from "@repo/db/schema"

import {
  chatActorTypes,
  chatMessageRoles,
  chatMessageSources,
  chatOrigins,
  chatParticipantTypes,
  chatStatuses,
  chatStreamStatuses,
  chatVisibilities,
} from "./chat.js"

describe("chat database vocabulary", () => {
  it("matches package chat constants", () => {
    assert.deepStrictEqual([...chatStatuses], [...chatStatusValues])
    assert.deepStrictEqual([...chatVisibilities], [...chatVisibilityValues])
    assert.deepStrictEqual([...chatOrigins], [...chatOriginValues])
    assert.deepStrictEqual([...chatActorTypes], [...chatActorTypeValues])
    assert.deepStrictEqual([...chatParticipantTypes], [...chatParticipantTypeValues])
    assert.deepStrictEqual([...chatMessageRoles], [...chatMessageRoleValues])
    assert.deepStrictEqual([...chatMessageSources], [...chatMessageSourceValues])
    assert.deepStrictEqual([...chatStreamStatuses], [...chatStreamStatusValues])
  })
})
