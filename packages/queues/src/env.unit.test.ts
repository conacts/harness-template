import { assert, describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"

import {
  createQueuesEnv,
  getQueueTopicPrefix,
  getVercelPollingQueueClientConfig,
  getVercelPollingQueueClientConfigEffect,
  getVercelQueueClientConfig,
} from "./env.js"
import { QueueClientConfigError } from "./errors.js"

describe("createQueuesEnv", () => {
  it("accepts optional Vercel Queues configuration", () => {
    const env = createQueuesEnv({
      QUEUE_TOPIC_PREFIX: "preview",
      VERCEL_DEPLOYMENT_ID: "dpl_123",
      VERCEL_REGION: "iad1",
    })

    expect(getQueueTopicPrefix(env)).toBe("preview")
    expect(getVercelQueueClientConfig(env)).toEqual({
      deploymentId: "dpl_123",
      region: "iad1",
    })
    expect(getVercelPollingQueueClientConfig(env)).toEqual({
      deploymentId: "dpl_123",
      region: "iad1",
    })
  })

  it("omits unset optional client config values", () => {
    expect(getVercelQueueClientConfig(createQueuesEnv({}))).toEqual({})
  })

  it("fails loudly when a polling client is requested without a region", () => {
    expect(() => getVercelPollingQueueClientConfig(createQueuesEnv({}))).toThrow(/VERCEL_REGION/)
  })

  it.effect("returns a typed config error when the polling client region is missing", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(getVercelPollingQueueClientConfigEffect(createQueuesEnv({})))

      assert.instanceOf(error, QueueClientConfigError)
      assert.strictEqual(error.missingKey, "VERCEL_REGION")
      assert.strictEqual(error.operation, "getVercelPollingQueueClientConfig")
    })
  )

  it("leaves authentication to the Vercel Queues SDK OIDC flow", () => {
    expect(getVercelQueueClientConfig(createQueuesEnv({ VERCEL_REGION: "iad1" }))).toEqual({
      region: "iad1",
    })
  })
})
