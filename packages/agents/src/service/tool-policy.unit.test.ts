import assert from "node:assert/strict"
import { describe, it } from "vitest"

import {
  createInvocationHash,
  createPreparedToolInputHash,
  createSanitizedToolErrorSummary,
  isPreparedToolInputHash,
} from "./tool-policy.js"

describe("agent tool policy", () => {
  it("binds sensitive input values into invocation hashes", () => {
    const reviewed = createInvocationHash(
      {
        agentRunId: "agent_run_1",
        input: { apiToken: "reviewed" },
        toolId: "test.secure_action",
      },
      "input",
      undefined
    )
    const replacement = createInvocationHash(
      {
        agentRunId: "agent_run_1",
        input: { apiToken: "replacement" },
        toolId: "test.secure_action",
      },
      "input",
      undefined
    )

    assert.notStrictEqual(reviewed, replacement)
    assert.match(reviewed ?? "", /^sha256:[a-f0-9]{64}$/)
    assert.match(replacement ?? "", /^sha256:[a-f0-9]{64}$/)
  })

  it("distinguishes null, undefined, and omitted invocation values", () => {
    const nullHash = createInvocationHash(
      { agentRunId: "agent_run_1", input: null, toolId: "test.secure_action" },
      "input",
      undefined
    )
    const undefinedHash = createInvocationHash(
      { agentRunId: "agent_run_1", input: undefined, toolId: "test.secure_action" },
      "input",
      undefined
    )
    const omittedHash = createInvocationHash(
      { agentRunId: "agent_run_1", toolId: "test.secure_action" },
      "input",
      undefined
    )

    assert.notStrictEqual(nullHash, undefinedHash)
    assert.match(nullHash ?? "", /^sha256:[a-f0-9]{64}$/)
    assert.match(undefinedHash ?? "", /^sha256:[a-f0-9]{64}$/)
    assert.strictEqual(omittedHash, null)
  })

  it("binds dynamic policy decisions to raw and prepared inputs", () => {
    const reviewed = createPreparedToolInputHash({
      agentRunId: "agent_run_1",
      preparedInput: { amount: 100 },
      rawInput: { amount: "100" },
      toolId: "billing.charge",
    })
    const changedPreparedInput = createPreparedToolInputHash({
      agentRunId: "agent_run_1",
      preparedInput: { amount: 101 },
      rawInput: { amount: "100" },
      toolId: "billing.charge",
    })

    assert.notStrictEqual(reviewed, changedPreparedInput)
    assert.match(reviewed, /^sha256:prepared-input-v1:[a-f0-9]{64}$/)
    assert.strictEqual(isPreparedToolInputHash(reviewed), true)
    assert.strictEqual(isPreparedToolInputHash("sha256:unprepared"), false)
  })

  it("still redacts sensitive keys from object error summaries", () => {
    const summary = createSanitizedToolErrorSummary(null, {
      apiToken: "sk_test_super_secret",
      reason: "provider rejected request",
    })

    assert.doesNotMatch(summary ?? "", /sk_test_super_secret/)
    assert.match(summary ?? "", /\[redacted\]/)
  })
})
