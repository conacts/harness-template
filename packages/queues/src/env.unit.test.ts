import { describe, expect, it } from "vitest"

import {
  createQueuesEnv,
  getQueueTopicPrefix,
  getVercelPollingQueueClientConfig,
  getVercelQueueClientConfig,
} from "./env.js"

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

  it("leaves authentication to the Vercel Queues SDK OIDC flow", () => {
    expect(getVercelQueueClientConfig(createQueuesEnv({ VERCEL_REGION: "iad1" }))).toEqual({
      region: "iad1",
    })
  })
})
