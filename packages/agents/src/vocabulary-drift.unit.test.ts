import { describe, it } from "vitest"
import assert from "node:assert/strict"

import {
  agentActorTypeValues,
  agentApprovalRequestStatusValues,
  agentProfileStatusValues,
  agentRunOriginValues,
  agentRunStatusValues,
  agentRunStepKindValues,
  agentRunStepStatusValues,
  agentToolInvocationStatusValues,
} from "@repo/db/schema"

import {
  agentActorTypes,
  agentApprovalRequestStatuses,
  agentProfileStatuses,
  agentRunOrigins,
  agentRunStatuses,
  agentRunStepKinds,
  agentRunStepStatuses,
  agentToolInvocationStatuses,
} from "./agents.js"

describe("agents database vocabulary", () => {
  it("matches package agent constants", () => {
    assert.deepStrictEqual([...agentProfileStatuses], [...agentProfileStatusValues])
    assert.deepStrictEqual([...agentRunStatuses], [...agentRunStatusValues])
    assert.deepStrictEqual([...agentRunOrigins], [...agentRunOriginValues])
    assert.deepStrictEqual([...agentActorTypes], [...agentActorTypeValues])
    assert.deepStrictEqual([...agentRunStepKinds], [...agentRunStepKindValues])
    assert.deepStrictEqual([...agentRunStepStatuses], [...agentRunStepStatusValues])
    assert.deepStrictEqual([...agentToolInvocationStatuses], [...agentToolInvocationStatusValues])
    assert.deepStrictEqual([...agentApprovalRequestStatuses], [...agentApprovalRequestStatusValues])
  })
})
