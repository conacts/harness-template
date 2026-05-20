import { describe, expect, it } from "vitest"

import {
  createQueuesEnv,
  getQueueTopicPrefix,
  getVercelPollingQueueClientConfig,
  getVercelQueueClientConfig,
  vercelQueueApiTokenSchema,
} from "./env.js"

describe("createQueuesEnv", () => {
  it("accepts optional Vercel Queues configuration", () => {
    const env = createQueuesEnv({
      QUEUE_TOPIC_PREFIX: "preview",
      VERCEL_DEPLOYMENT_ID: "dpl_123",
      VERCEL_QUEUE_API_TOKEN: "vqs_token",
      VERCEL_REGION: "iad1",
    })

    expect(getQueueTopicPrefix(env)).toBe("preview")
    expect(getVercelQueueClientConfig(env)).toEqual({
      deploymentId: "dpl_123",
      region: "iad1",
      token: "vqs_token",
    })
    expect(getVercelPollingQueueClientConfig(env)).toEqual({
      deploymentId: "dpl_123",
      region: "iad1",
      token: "vqs_token",
    })
  })

  it("omits unset optional client config values", () => {
    expect(getVercelQueueClientConfig(createQueuesEnv({}))).toEqual({})
  })

  it("fails loudly when a polling client is requested without a region", () => {
    expect(() => getVercelPollingQueueClientConfig(createQueuesEnv({}))).toThrow(/VERCEL_REGION/)
  })

  it("rejects placeholder queue API tokens", () => {
    expect(vercelQueueApiTokenSchema.safeParse("*****").success).toBe(false)
  })
})
