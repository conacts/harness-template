import { createApiApp, createConnectorsApiService, createDocumentsApiService } from "@repo/api"
import { hasEnabledCronJobs } from "@repo/cron"
import {
  createInMemoryStorageBlobService,
  createStorageService,
  type StorageService,
} from "@repo/storage"
import { createVercelWorkspaceQueuePublisher } from "@repo/workspaces"

import { createApiAgentsService } from "./agent-service.js"
import { createApiExportsService } from "./export-service.js"
import { deploymentRuntime, env } from "./env.js"
import { createApiIngressRateLimitOptions } from "./ingress-rate-limit.js"
import { resolveApiRuntimePolicy } from "./runtime-policy.js"

const runtimePolicy = resolveApiRuntimePolicy({
  hasBlobStorage: Boolean(env.BLOB_READ_WRITE_TOKEN),
  hasEnabledCronJobs: hasEnabledCronJobs(),
  nodeEnv: env.NODE_ENV,
  runtime: deploymentRuntime,
  workflowRuntimeEnabled: env.WORKFLOW_RUNTIME_ENABLED === "1",
})
const workflows = await createApiWorkflowStarter(runtimePolicy.startWorkflows)
const ingressRateLimit = await createApiIngressRateLimitOptions({
  identitySecret: env.INGRESS_RATE_LIMIT_IDENTITY_SECRET,
  requireSharedStore: runtimePolicy.requireSharedIngressRateLimitStore,
})
const agentsService = await createApiAgentsService({
  includeHarnessDevTools: runtimePolicy.includeHarnessDevTools,
})
const localStorageService = createInMemoryStorageService(runtimePolicy.useInMemoryStorage)

const app = createApiApp({
  agentsService,
  connectorsService: localStorageService
    ? createConnectorsApiService({ storage: localStorageService })
    : undefined,
  cronSecret: env.CRON_SECRET,
  documentsService: localStorageService
    ? createDocumentsApiService({ storage: localStorageService })
    : undefined,
  exportsService: createApiExportsService({ storage: localStorageService }),
  ingressRateLimit,
  requireSharedIngressRateLimitStore: runtimePolicy.requireSharedIngressRateLimitStore,
  workspaceQueuePublisher: runtimePolicy.useVercelWorkspaceQueue
    ? createVercelWorkspaceQueuePublisher()
    : undefined,
  workflows,
})

export default app

async function createApiWorkflowStarter(enabled: boolean) {
  if (!enabled) {
    return undefined
  }

  const { createWorkflowStarter } = await import("@repo/workflows")

  return createWorkflowStarter()
}

function createInMemoryStorageService(enabled: boolean): StorageService | undefined {
  if (!enabled) {
    return undefined
  }

  const blobService = createInMemoryStorageBlobService()

  return createStorageService({
    getBlobService: () => blobService,
  })
}
